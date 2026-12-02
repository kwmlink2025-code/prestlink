import Link from "next/link";
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-3 p-6 text-center">
      <h1 className="text-3xl font-bold">Prest<span className="text-accent">Link</span></h1>
      <p className="text-sm text-muted">コーティング事業統合管理システム</p>
      <p className="mt-4 text-xs text-muted">デモ用の入口一覧（本番では各URLを個別に案内します）</p>
      {[["/admin/login", "管理者"], ["/customer/login", "取引先"], ["/partner/login", "業務提携先"]].map(([h, t]) => (
        <Link key={h} href={h} className="flex min-h-12 items-center justify-center rounded-lg border border-line bg-surface hover:border-silver">{t}ログイン <span className="ml-2 text-xs text-muted">{h}</span></Link>
      ))}
    </main>
  );
}
