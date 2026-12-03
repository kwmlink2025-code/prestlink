import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { ImportForm } from "@/components/ImportForm";
import { saveItemAction, previewImportAction, applyImportAction } from "@/app/actions";
import { yen, jst } from "@/lib/money";

export default async function Products() {
  await connection();
  const [items, logs] = await Promise.all([repo.items(), repo.auditLogs(10)]);
  const f = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="grid grid-cols-1 gap-1 text-xs">{label}<input name={name} className={input} {...props} /></label>;
  return (
    <>
      <PageHeader title="商品マスター" desc="商品と施工メニューの登録。1件ずつの手入力と、CSVでのまとめて取り込みができます。" />
      <Section title="CSVでまとめて取り込む" desc="①CSVを選ぶ → ②「プレビュー」で変更点を確認 → ③「この内容で反映」。エラーが1件でもあれば反映されません">
        <Card className="grid grid-cols-1 gap-3">
          <a href="/api/catalog/items.csv" className="text-sm text-silver underline">現在のマスターをCSVでダウンロード（そのまま編集して取り込めます）</a>
          <ImportForm preview={previewImportAction} apply={applyImportAction} />
        </Card>
      </Section>
      <Section title="1件ずつ登録・修正する" desc="既にあるコードを入力すると、その商品の内容を更新します">
        <Card><ActionForm action={saveItemAction} className="grid grid-cols-1 gap-2">
          <div className="grid grid-cols-2 gap-2">{f("code", "コード", { required: true })}<label className="grid grid-cols-1 gap-1 text-xs">種別<select name="kind" className={input}><option value="product">商品</option><option value="service">施工</option></select></label></div>
          {f("name", "名称", { required: true })}
          <div className="grid grid-cols-3 gap-2">{f("listPrice", "定価", { type: "number", inputMode: "numeric", required: true })}{f("standardPrice", "標準販売価格", { type: "number", inputMode: "numeric", required: true })}{f("cost", "仕入原価", { type: "number", inputMode: "numeric", required: true })}</div>
          <div className="grid grid-cols-4 gap-2">{f("taxRate", "税率", { type: "number", inputMode: "numeric", defaultValue: 10 })}{f("unit", "単位", { required: true, defaultValue: "本" })}{f("minStock", "最低在庫", { type: "number", inputMode: "numeric" })}{f("targetStock", "適正在庫", { type: "number", inputMode: "numeric" })}</div>
          <div className="grid grid-cols-2 gap-2">{f("workMinutes", "作業時間(分)・施工のみ", { type: "number", inputMode: "numeric", placeholder: "例 180" })}{f("partnerFee", "標準委託費(円)・施工のみ", { type: "number", inputMode: "numeric", placeholder: "例 14000" })}</div>
          <p className="text-xs text-muted">作業時間は予約枠の計算に、標準委託費は予約時の提携先への委託費に使います。既存の商品を更新するときは、今の値も入力してください（空欄にすると未設定になります）。</p>
          <ConfirmSubmit full confirm={{ title: "商品マスターに保存しますか？", points: ["新しいコードなら追加、既存のコードなら内容を上書きします", "変更前と変更後の内容が監査ログに残ります", "確定済みの注文・請求の金額は変わりません"], ok: "保存する" }}>✔ 商品マスターに保存する</ConfirmSubmit>
        </ActionForm></Card>
      </Section>
      <Section title={`登録済み（${items.length}）`}>
        {items.map((i) => <Card key={i.id} className="flex justify-between gap-2 text-sm"><div className="min-w-0"><div className="truncate font-semibold">{i.name}</div><div className="text-xs text-muted">{i.code} ・ {i.kind === "product" ? "商品" : "施工"} ・ 原価 {yen(i.cost)}{i.kind === "service" && ` ・ 作業 ${i.workMinutes ?? "未設定"}分 ・ 委託費 ${i.partnerFee != null ? yen(i.partnerFee) : "未設定"}`}</div></div><div className="shrink-0 text-right"><div>{yen(i.standardPrice)}</div><div className="text-xs text-muted">定価 {yen(i.listPrice)}</div></div></Card>)}
      </Section>
      <Section title="変更の履歴（監査ログ・新しい順）">
        {logs.length === 0 && <Card className="text-muted">まだありません</Card>}
        {logs.map((l) => <Card key={l.id} className="text-xs"><b>{l.action}</b> {l.target} ・ {l.actor} ・ {jst(l.at)}</Card>)}
      </Section>
    </>
  );
}
