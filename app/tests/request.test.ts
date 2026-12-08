import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { validateRequest, verifyOriginal, originalHash, canonical, type RequestMeta } from "../src/lib/request";
import { addDays, todayJST } from "../src/lib/dates";
import { items as seedItems } from "../src/lib/repo/memory";

const today = todayJST();
const px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const services = seedItems.filter((i) => i.kind === "service").map((i) => i.id);
const base = { menuId: "s1", vehicle: "プリウス", requesterName: "青木 太郎", optionItemIds: [] as string[], attachments: [] as { name: string; dataUrl: string }[] };
const appMeta = (over: Partial<RequestMeta["request"]> = {}, channel: RequestMeta["channel"] = "app"): RequestMeta => ({
  request: { requesterName: "青木 太郎", optionItemIds: [], ...over }, channel, enteredBy: { role: channel === "app" ? "customer" : "admin", userId: "u1", name: channel === "app" ? "青木 太郎" : "管理者" },
});
const create = (meta: RequestMeta, over: Record<string, unknown> = {}) =>
  r.createServiceOrder({ customerId: "c1", branchName: "横浜店", itemId: "s1", vehicle: "プリウス", plate: "横浜 300 あ 1", date: addDays(today, 5), meta, ...over });

describe("依頼内容の検証", () => {
  const ctx = { today, serviceIds: services };
  it("正常な入力は通る", () => expect(validateRequest(base, ctx)).toBeNull());
  it("必須・形式・上限を守らせる", () => {
    expect(validateRequest({ ...base, requesterName: " " }, ctx)).not.toBeNull();
    expect(validateRequest({ ...base, vin: "あいう" }, ctx)).not.toBeNull();
    expect(validateRequest({ ...base, desiredDeadline: "2000-01-01" }, ctx)).not.toBeNull();
    expect(validateRequest({ ...base, optionItemIds: ["s1"] }, ctx)).not.toBeNull(); // メニューと同じ
    expect(validateRequest({ ...base, optionItemIds: ["zzz"] }, ctx)).not.toBeNull();
    expect(validateRequest({ ...base, attachments: [{ name: "a", dataUrl: "data:image/svg+xml;base64,AAAA" }] }, ctx)).not.toBeNull();
    expect(validateRequest({ ...base, attachments: Array(4).fill({ name: "a.png", dataUrl: px }) }, ctx)).not.toBeNull();
  });
});

describe("依頼原本", () => {
  it("確定と同時に原本・入力者・日時・経路・価格が保存される", async () => {
    const res = await create(appMeta({ vin: "ZVW50-1234567" }));
    if (!res.ok) throw new Error(res.error);
    const o = res.value, org = (await r.original(o.id))!;
    expect(org.version).toBe(1);
    expect(org.channel).toBe("app");
    expect(org.enteredBy).toEqual({ role: "customer", userId: "u1", name: "青木 太郎" });
    expect(org.requester.name).toBe("青木 太郎");
    expect(org.input.vin).toBe("ZVW50-1234567");
    expect(org.lines).toEqual(o.lines);
    expect(org.receivedAt).toBe(o.receivedAt);
    expect(verifyOriginal(org)).toBe(true);
    expect(o.confirmation?.state).toBe("confirmed"); // 取引先が自分で入力
  });
  it("追加オプションは明細に価格つきで加わり、メインの明細は先頭のまま", async () => {
    const res = await create(appMeta({ optionItemIds: ["s2"] }));
    if (!res.ok) throw new Error(res.error);
    expect(res.value.lines.map((l) => l.itemId)).toEqual(["s1", "s2"]);
    expect((await r.original(res.value.id))!.lines).toHaveLength(2);
  });
  it("マスター(取引先名・価格)が後で変わっても原本は変わらない", async () => {
    const res = await create(appMeta());
    if (!res.ok) throw new Error(res.error);
    const before = await r.original(res.value.id);
    const items = await r.items();
    const s1 = items.find((i) => i.id === "s1")!;
    await r.saveItem({ ...s1, name: "名称変更後", listPrice: s1.listPrice + 1000 }, "admin");
    const after = (await r.original(res.value.id))!;
    expect(after).toEqual(before);
    expect(after.master.items.find((i) => i.id === "s1")!.name).toBe(s1.name);
    expect(after.lines[0].unitPrice).toBe(res.value.lines[0].unitPrice);
    await r.saveItem(s1, "admin"); // 元に戻す
  });
  it("原本の内容が書き換わると検知できる", async () => {
    const res = await create(appMeta());
    if (!res.ok) throw new Error(res.error);
    const org = (await r.original(res.value.id))!;
    const forged = { ...org, input: { ...org.input, vehicle: "別の車" } };
    expect(verifyOriginal(forged)).toBe(false);
    expect(originalHash(org)).toBe(org.hash);
    expect(canonical({ b: 1, a: [2, { d: undefined, c: 3 }] })).toBe('{"a":[2,{"c":3}],"b":1}');
  });
  it("原本には更新・削除の操作が無い(リポジトリに存在しない)", () => {
    const names = Object.keys(r);
    expect(names.filter((n) => /original|attachment/i.test(n)).sort()).toEqual(["attachments", "original"]);
  });
  it("不正な依頼は注文も原本も作らない", async () => {
    const before = (await r.orders()).length;
    const bad = await create(appMeta({ requesterName: "" }));
    expect(bad.ok).toBe(false);
    expect((await r.orders()).length).toBe(before);
  });
  it("添付は原本から参照され、内容のハッシュを持つ", async () => {
    const res = await create({ ...appMeta(), attachments: [{ name: "前面.png", dataUrl: px }] });
    if (!res.ok) throw new Error(res.error);
    const org = (await r.original(res.value.id))!, atts = await r.attachments(res.value.id);
    expect(atts).toHaveLength(1);
    expect(org.attachments[0]).toEqual({ id: atts[0].id, name: "前面.png", hash: atts[0].hash });
  });
});

describe("代理入力と取引先の確認", () => {
  it("代理入力は入力経路・入力者・受付日時が残り、取引先の確認待ちから始まる", async () => {
    const res = await create(appMeta({ contactedAt: "2026-12-08T10:15:00+09:00", sourceNote: "電話：来週火曜に施工希望" }, "phone"));
    if (!res.ok) throw new Error(res.error);
    const o = res.value, org = (await r.original(o.id))!;
    expect(o.channel).toBe("phone");
    expect(org.enteredBy.role).toBe("admin");
    expect(org.input.contactedAt).toBe("2026-12-08T10:15:00+09:00");
    expect(org.input.sourceNote).toContain("電話");
    expect(o.confirmation?.state).toBe("pending");
  });
  it("他の取引先は確認できない。自社は確認でき、再実行しても二重にならない", async () => {
    const res = await create(appMeta({}, "line"));
    if (!res.ok) throw new Error(res.error);
    const id = res.value.id;
    expect((await r.confirmRequest(id, "c2", "confirmed", "x")).ok).toBe(false);
    expect((await r.confirmRequest(id, "c1", "confirmed", "u1")).ok).toBe(true);
    const at = (await r.order(id))!.confirmation!.at;
    expect((await r.confirmRequest(id, "c1", "confirmed", "u1")).ok).toBe(true);
    expect((await r.order(id))!.confirmation!.at).toBe(at);
    expect((await r.confirmRequest(id, "c1", "disputed", "u1", "違います")).ok).toBe(false); // 確認済みは覆せない(変更は変更申請で)
    expect((await r.auditLogs(200)).filter((a) => a.target === id && a.action === "order.request.confirmed")).toHaveLength(1);
  });
  it("相違の連絡は内容が必須で、記録される", async () => {
    const res = await create(appMeta({}, "mail"));
    if (!res.ok) throw new Error(res.error);
    expect((await r.confirmRequest(res.value.id, "c1", "disputed", "u1", " ")).ok).toBe(false);
    expect((await r.confirmRequest(res.value.id, "c1", "disputed", "u1", "車種が違います")).ok).toBe(true);
    expect((await r.order(res.value.id))!.confirmation).toMatchObject({ state: "disputed", note: "車種が違います" });
  });
  it("移行前の受注(原本なし)は確認の対象外", async () => {
    expect((await r.original("1001"))).toBeUndefined();
    expect((await r.confirmRequest("1001", "c1", "confirmed", "u1")).ok).toBe(false);
  });
});
