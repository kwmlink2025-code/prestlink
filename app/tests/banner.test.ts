import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { activeBanners, validateBanner, type BannerInput } from "../src/lib/banner";

const base: BannerInput = { title: "テスト広告", placements: ["customer_login"], active: true, order: 1 };

describe("バナー", () => {
  it("危険なリンク・画像・場所なし・期間逆転を拒否する", () => {
    expect(validateBanner(base)).toBeNull();
    expect(validateBanner({ ...base, linkUrl: "javascript:alert(1)" })).not.toBeNull();
    expect(validateBanner({ ...base, imageData: "data:image/svg+xml;base64,AAAA" })).not.toBeNull();
    expect(validateBanner({ ...base, placements: [] })).not.toBeNull();
    expect(validateBanner({ ...base, startDate: "2026-12-10", endDate: "2026-12-01" })).not.toBeNull();
  });

  it("登録→場所と期間で出し分け→非公開→削除", async () => {
    const saved = await r.saveBanner({ ...base, startDate: "2026-12-01", endDate: "2026-12-31" }, "admin");
    if (!saved.ok) throw new Error(saved.error);
    const id = saved.value.id;
    const shown = async (p: "customer_login" | "customer_request", day: string) => activeBanners(await r.banners(), p, day).some((b) => b.id === id);
    expect(await shown("customer_login", "2026-12-31")).toBe(true);
    expect(await shown("customer_login", "2027-01-01")).toBe(false);
    expect(await shown("customer_request", "2026-12-15")).toBe(false);
    expect((await r.saveBanner({ ...base, id, active: false }, "admin")).ok).toBe(true);
    expect(await shown("customer_login", "2026-12-15")).toBe(false);
    expect((await r.deleteBanner(id, "admin")).ok).toBe(true);
    expect((await r.banners()).some((b) => b.id === id)).toBe(false);
    expect((await r.saveBanner({ ...base, id }, "admin")).ok).toBe(false);
  });
});
