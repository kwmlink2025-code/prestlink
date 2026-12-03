import { NextResponse, type NextRequest } from "next/server";
import { ALLOWED, COOKIE, verifyRole, authBackend, type Role } from "@/lib/session";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const area = pathname.split("/")[1] as Role;
  if (/^\/(admin|partner|customer)\/login(\/|$)/.test(pathname)) return NextResponse.next(); // ログイン・パスワード再設定は未ログインで開ける
  if (authBackend() === "firebase") return req.cookies.get(COOKIE)?.value ? NextResponse.next() : NextResponse.redirect(new URL(`/${area}/login`, req.url)); // 厳密な検証・役割判定はlayout/Server Actionで実施
  const role = await verifyRole(req.cookies.get(COOKIE)?.value);
  if (!role || !ALLOWED[area].includes(role)) return NextResponse.redirect(new URL(`/${area}/login`, req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/admin/:path*", "/partner/:path*", "/customer/:path*"] };
