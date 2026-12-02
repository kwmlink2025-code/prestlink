/* eslint-disable jsx-a11y/alt-text -- react-pdf */
import path from "node:path";
import { Document, Page, Text, View, StyleSheet, Font } from "@react-pdf/renderer";
import type { Statement } from "../domain";
import { ISSUER } from "../billing";

const dir = path.join(process.cwd(), "src/assets/fonts");
Font.register({ family: "NotoSansJP", fonts: [{ src: path.join(dir, "NotoSansJP-Regular.ttf") }, { src: path.join(dir, "NotoSansJP-Bold.ttf"), fontWeight: 700 }] });
Font.registerHyphenationCallback((w) => [w]);
const y = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const st = StyleSheet.create({
  page: { fontFamily: "NotoSansJP", fontSize: 9.5, padding: 40, color: "#111" },
  title: { fontSize: 20, fontWeight: 700, textAlign: "center", marginBottom: 14, letterSpacing: 3 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  th: { flexDirection: "row", backgroundColor: "#222", color: "#fff", padding: 4 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#bbb", padding: 4 },
  wm: { position: "absolute", top: 300, left: 120, fontSize: 70, color: "#e5e5e5", transform: "rotate(-30deg)" },
});
export function StatementPDF({ s }: { s: Statement }) {
  return (
    <Document title={`支払明細書 ${s.no ?? "下書き"}`} author={ISSUER.name}>
      <Page size="A4" style={st.page}>
        {s.status === "draft" && <Text style={st.wm} fixed>下書き</Text>}
        {s.status === "void" && <Text style={st.wm} fixed>取消済</Text>}
        <Text style={st.title}>支 払 明 細 書</Text>
        <View style={st.row}>
          <View><Text style={{ fontSize: 14, fontWeight: 700 }}>{s.partnerName} 様</Text>
            <Text style={{ marginTop: 6 }}>{s.invoiceRegistered ? `適格請求書発行事業者 ${s.registrationNo ?? ""}` : "適格請求書発行事業者以外"}</Text></View>
          <View style={{ width: 200 }}><Text>明細書番号: {s.no ?? "（未確定）"}</Text><Text>対象期間末: {s.periodEnd}</Text><Text>発行日: {s.issuedAt?.slice(0, 10) ?? "—"}</Text><Text style={{ marginTop: 6, fontWeight: 700 }}>{ISSUER.name}</Text></View>
        </View>
        <View style={{ marginTop: 14 }}>
          <View style={st.th}><Text style={{ width: 70 }}>納品日</Text><Text style={{ flex: 1 }}>案件</Text><Text style={{ width: 80, textAlign: "right" }}>委託費(税抜)</Text></View>
          {s.items.map((i, k) => <View key={k} style={st.tr} wrap={false}><Text style={{ width: 70 }}>{i.deliveredOn}</Text><Text style={{ flex: 1 }}>{i.orderNo}</Text><Text style={{ width: 80, textAlign: "right" }}>{y(i.amountNet)}</Text></View>)}
        </View>
        <View style={{ alignSelf: "flex-end", width: 220, marginTop: 10 }} wrap={false}>
          <View style={st.row}><Text>小計(税抜)</Text><Text>{y(s.net)}</Text></View>
          <View style={st.row}><Text>消費税(10%)</Text><Text>{s.invoiceRegistered ? y(s.tax) : "—"}</Text></View>
          <View style={[st.row, { fontWeight: 700, fontSize: 12, marginTop: 4 }]}><Text>お支払額</Text><Text>{y(s.total)}</Text></View>
          {s.paidAt && <Text style={{ marginTop: 4 }}>支払日: {s.paidAt}</Text>}
        </View>
      </Page>
    </Document>
  );
}
