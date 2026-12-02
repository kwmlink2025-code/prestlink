/* eslint-disable jsx-a11y/alt-text -- react-pdf */
import path from "node:path";
import { Document, Page, Text, View, StyleSheet, Font } from "@react-pdf/renderer";
import type { Invoice } from "../domain";
import { ISSUER, balanceOf } from "../billing";

const dir = path.join(process.cwd(), "src/assets/fonts");
Font.register({ family: "NotoSansJP", fonts: [{ src: path.join(dir, "NotoSansJP-Regular.ttf") }, { src: path.join(dir, "NotoSansJP-Bold.ttf"), fontWeight: 700 }] });
Font.registerHyphenationCallback((w) => [w]);
const y = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const st = StyleSheet.create({
  page: { fontFamily: "NotoSansJP", fontSize: 9.5, padding: 40, color: "#111" },
  title: { fontSize: 20, fontWeight: 700, textAlign: "center", marginBottom: 14, letterSpacing: 4 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  th: { flexDirection: "row", backgroundColor: "#222", color: "#fff", padding: 4 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#bbb", padding: 4 },
  c1: { width: 62 }, c2: { width: 92 }, c3: { flex: 1 }, c4: { width: 34, textAlign: "right" }, c5: { width: 70, textAlign: "right" },
  wm: { position: "absolute", top: 300, left: 120, fontSize: 70, color: "#e5e5e5", transform: "rotate(-30deg)" },
});

export function InvoicePDF({ inv }: { inv: Invoice }) {
  return (
    <Document title={`請求書 ${inv.no ?? "下書き"}`} author={ISSUER.name}>
      <Page size="A4" style={st.page}>
        {inv.status !== "issued" && <Text style={st.wm} fixed>{inv.status === "void" ? "取消済" : "下書き"}</Text>}
        <Text style={st.title}>請 求 書</Text>
        <View style={st.row}>
          <View style={{ flex: 1 }}><Text style={{ fontSize: 14, fontWeight: 700 }}>{inv.customerName} 御中</Text>
            <Text style={{ marginTop: 10, fontSize: 11 }}>ご請求金額 <Text style={{ fontSize: 16, fontWeight: 700 }}>{y(inv.gross)}</Text>（税込）</Text></View>
          <View style={{ width: 210 }}>
            <Text>請求書番号: {inv.no ?? "（未確定）"}</Text>
            <Text>発行日: {inv.issuedAt?.slice(0, 10) ?? "—"}　締め日: {inv.periodEnd}</Text>
            <Text>お支払期限: {inv.dueDate}</Text>
            <Text style={{ marginTop: 6, fontWeight: 700 }}>{ISSUER.name}</Text>
            <Text>登録番号: {inv.registrationNo}</Text>
          </View>
        </View>
        <View style={{ marginTop: 14 }}>
          <View style={st.th}><Text style={st.c1}>納品日</Text><Text style={st.c2}>受注番号</Text><Text style={st.c3}>内容</Text><Text style={st.c4}>税率</Text><Text style={st.c5}>金額(税抜)</Text></View>
          {inv.lines.map((l, i) => (
            <View key={i} style={st.tr} wrap={false}><Text style={st.c1}>{l.deliveredOn}</Text><Text style={st.c2}>{l.orderNo}</Text><Text style={st.c3}>{l.description}</Text><Text style={st.c4}>{l.taxRate}%</Text><Text style={st.c5}>{y(l.net)}</Text></View>
          ))}
        </View>
        <View style={{ alignSelf: "flex-end", width: 240, marginTop: 10 }} wrap={false}>
          {inv.byRate.map((b) => <View key={b.rate} style={st.row}><Text>{b.rate}%対象 {y(b.net)}　消費税</Text><Text>{y(b.tax)}</Text></View>)}
          <View style={[st.row, { marginTop: 4, fontWeight: 700, fontSize: 12 }]}><Text>合計(税込)</Text><Text>{y(inv.gross)}</Text></View>
          <View style={st.row}><Text>入金済額</Text><Text>{y(inv.paid)}</Text></View>
          <View style={[st.row, { fontWeight: 700 }]}><Text>請求残高</Text><Text>{y(balanceOf(inv))}</Text></View>
        </View>
        <Text style={{ marginTop: 20, fontSize: 8, color: "#666" }}>{ISSUER.note}</Text>
      </Page>
    </Document>
  );
}
