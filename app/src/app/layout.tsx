import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PrefsProvider } from "@/components/PrefsProvider";
import { PREFS_COOKIE, parsePrefs } from "@/lib/prefs";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport = { themeColor: "#0a0a0b", viewportFit: "cover" as const };
export const metadata: Metadata = {
  title: "PrestLink",
  description: "コーティング事業統合管理システム",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // 利用者の表示設定(文字サイズ・詰め具合・コントラスト)を最初の描画から反映する
  const prefs = parsePrefs((await cookies()).get(PREFS_COOKIE)?.value);
  return (
    <html
      lang="ja"
      data-text={prefs.textSize}
      data-density={prefs.density}
      data-contrast={prefs.contrast}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><PrefsProvider initial={prefs}>{children}</PrefsProvider></body>
    </html>
  );
}
