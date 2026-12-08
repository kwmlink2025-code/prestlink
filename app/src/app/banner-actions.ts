"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { requireArea } from "@/lib/auth";
import type { BannerPlacement } from "@/lib/domain";
import type { FormState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveBannerAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const r = await repo.saveBanner({
    id: str(f, "id") || undefined,
    title: str(f, "title"),
    body: str(f, "body") || undefined,
    imageData: str(f, "imageData") || undefined,
    linkUrl: str(f, "linkUrl") || undefined,
    placements: f.getAll("placements").map(String) as BannerPlacement[],
    startDate: str(f, "startDate") || undefined,
    endDate: str(f, "endDate") || undefined,
    active: f.get("active") === "on",
    order: Number(str(f, "order") || 0),
  }, "admin");
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  // 新規登録後は入力欄を空に戻す(二重登録を防ぐ)
  if (!str(f, "id")) redirect("/admin/banners?saved=1");
  return { ok: "バナーを保存しました" };
}

export async function deleteBannerAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const r = await repo.deleteBanner(str(f, "id"), "admin");
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: "バナーを削除しました" };
}
