/* eslint-disable jsx-a11y/alt-text -- react-pdf の Image は alt を持たない */
import path from "node:path";
import { Document, Page, Text, View, Image, StyleSheet, Font } from "@react-pdf/renderer";
import type { DocSnapshot } from "../domain";
import { jst } from "../money";

const dir = path.join(process.cwd(), "src/assets/fonts");
Font.register({ family: "NotoSansJP", fonts: [{ src: path.join(dir, "NotoSansJP-Regular.ttf") }, { src: path.join(dir, "NotoSansJP-Bold.ttf"), fontWeight: 700 }] });
Font.registerHyphenationCallback((w) => [w]); // 日本語の不自然な折返し防止

const y = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const st = StyleSheet.create({
  page: { fontFamily: "NotoSansJP", fontSize: 10, padding: 40, color: "#111" },
  title: { fontSize: 20, fontWeight: 700, textAlign: "center", marginBottom: 16, letterSpacing: 4 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  box: { borderWidth: 1, borderColor: "#999", padding: 8, marginBottom: 10 },
  th: { flexDirection: "row", backgroundColor: "#222", color: "#fff", paddingVertical: 4, paddingHorizontal: 4 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#bbb", paddingVertical: 4, paddingHorizontal: 4 },
  name: { flex: 5 }, qty: { flex: 1.2, textAlign: "right" }, price: { flex: 2, textAlign: "right" },
  sign: { width: 160, height: 70, objectFit: "contain" },
  foot: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 8, color: "#666", textAlign: "center" },
});

export function DeliveryNote({ s, version }: { s: DocSnapshot; version: number }) {
  return (
    <Document title={`納品書 ${s.no}`} author={s.issuerName}>
      <Page size="A4" style={st.page}>
        <Text style={st.title}>納 品 書{version > 1 ? `（訂正 v${version}）` : ""}</Text>
        <View style={st.row}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: 700 }}>{s.customerName} 御中</Text>
            <Text>{s.branchName}</Text>
          </View>
          <View style={{ width: 200 }}>
            <Text>納品書番号: {s.no}</Text>
            <Text>納品日: {s.deliveredOn}</Text>
            <Text style={{ marginTop: 6, fontWeight: 700 }}>{s.issuerName}</Text>
          </View>
        </View>
        {(s.vehicle || s.plate) && <View style={[st.box, { marginTop: 12 }]}><Text>対象車両: {s.vehicle} {s.plate && `（${s.plate}）`}</Text></View>}
        <View style={{ marginTop: 12 }}>
          <View style={st.th}><Text style={st.name}>品名・施工内容</Text><Text style={st.qty}>数量</Text>{s.showAmounts && <Text style={st.price}>単価</Text>}{s.showAmounts && <Text style={st.price}>金額(税抜)</Text>}</View>
          {s.lines.map((l, i) => (
            <View key={i} style={st.tr} wrap={false}>
              <Text style={st.name}>{l.name}</Text><Text style={st.qty}>{l.qty}{l.unit}</Text>
              {s.showAmounts && <Text style={st.price}>{y(l.unitPrice)}</Text>}{s.showAmounts && <Text style={st.price}>{y(l.unitPrice * l.qty)}</Text>}
            </View>
          ))}
        </View>
        {s.showAmounts && (
          <View style={{ alignSelf: "flex-end", width: 220, marginTop: 10 }}>
            <View style={st.row}><Text>小計(税抜)</Text><Text>{y(s.net)}</Text></View>
            <View style={st.row}><Text>消費税</Text><Text>{y(s.tax)}</Text></View>
            <View style={[st.row, { fontWeight: 700, fontSize: 12, marginTop: 2 }]}><Text>合計</Text><Text>{y(s.gross)}</Text></View>
          </View>
        )}
        <View style={[st.box, { marginTop: 24 }]} wrap={false}>
          <Text>受領者: {s.receiverName}　　{s.signedAt && `受領日時: ${jst(s.signedAt)}`}</Text>
          {s.signatureDataUrl ? <Image src={s.signatureDataUrl} style={st.sign} /> : <Text style={{ color: "#c00" }}>※サイン未取得（明細変更のため再取得が必要です）</Text>}
          {s.partnerName && <Text>担当: {s.partnerName}</Text>}
        </View>
        <Text style={st.foot}>手書きサインは受領確認の記録であり、法的な電子署名ではありません。 / {s.issuerName}</Text>
      </Page>
    </Document>
  );
}
