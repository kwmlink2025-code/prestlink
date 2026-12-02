import Link from "next/link";
import { Card } from "@/components/ui";
export default function CHome() {
  return (
    <div className="grid gap-3">
      <Link href="/customer/request"><Card className="min-h-20"><div className="text-lg font-bold">🔧 施工を依頼する</div><div className="text-sm text-muted">車両・メニュー・希望日を入力</div></Card></Link>
      <Link href="/customer/products"><Card className="min-h-20"><div className="text-lg font-bold">🛒 商品を注文する</div><div className="text-sm text-muted">御社専用価格で表示されます</div></Card></Link>
      <Link href="/customer/history"><Card className="min-h-20"><div className="text-lg font-bold">☰ 履歴・進捗を見る</div></Card></Link>
    </div>
  );
}
