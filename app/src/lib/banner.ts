import type { Banner, BannerPlacement } from "./domain";

export const PLACEMENTS: { id: BannerPlacement; label: string }[] = [
  { id: "customer_login", label: "取引先のログイン画面" },
  { id: "customer_request", label: "取引先の施工依頼フォーム" },
];
export const MAX_BANNERS = 20;
/** 1つの場所に同時に出す上限 */
export const MAX_SHOWN = 3;
/** Firestoreの1ドキュメント上限(約1MB)に収まる大きさ */
export const MAX_IMAGE_CHARS = 400_000;

export type BannerInput = Omit<Banner, "id" | "updatedAt" | "deleted"> & { id?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateBanner(b: BannerInput): string | null {
  if (!b.title.trim() || b.title.length > 60) return "タイトルは1〜60文字で入力してください";
  if ((b.body?.length ?? 0) > 120) return "本文は120文字以内にしてください";
  if (b.imageData && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.imageData)) return "画像の形式が不正です(JPEG/PNG/WebP)";
  if ((b.imageData?.length ?? 0) > MAX_IMAGE_CHARS) return "画像が大きすぎます。別の画像を選んでください";
  if (b.linkUrl && !isWebUrl(b.linkUrl)) return "リンク先は https:// または http:// で始まるURLにしてください";
  if (b.placements.length === 0 || b.placements.some((p) => !PLACEMENTS.some((x) => x.id === p))) return "表示する場所を選んでください";
  if ((b.startDate && !DATE.test(b.startDate)) || (b.endDate && !DATE.test(b.endDate))) return "期間の日付が不正です";
  if (b.startDate && b.endDate && b.endDate < b.startDate) return "終了日は開始日以降にしてください";
  if (!Number.isInteger(b.order) || b.order < 0 || b.order > 999) return "表示順は0〜999の整数にしてください";
  return null;
}

export function isWebUrl(s: string) {
  try { return ["http:", "https:"].includes(new URL(s).protocol); } catch { return false; }
}

export function activeBanners(list: Banner[], placement: BannerPlacement, today: string): Banner[] {
  return list
    .filter((b) => !b.deleted && b.active && b.placements.includes(placement) && (!b.startDate || b.startDate <= today) && (!b.endDate || b.endDate >= today))
    .sort((a, b) => a.order - b.order || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_SHOWN);
}

/** 監査ログに画像本体を残さない */
export const forAudit = (b: Banner) => ({ ...b, imageData: b.imageData ? `(画像 ${b.imageData.length}文字)` : undefined });
