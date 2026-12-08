import { repo } from "@/lib/repo";
import { activeBanners } from "@/lib/banner";
import { todayJST } from "@/lib/dates";
import type { Banner, BannerPlacement } from "@/lib/domain";

/** 指定の場所に出すバナー。取得に失敗しても画面(ログイン・依頼)は使えるように何も出さない。 */
export async function AdBanner({ placement }: { placement: BannerPlacement }) {
  let list: Banner[] = [];
  try {
    list = activeBanners(await repo.banners(), placement, todayJST());
  } catch (e) {
    console.error("banner load failed", e);
  }
  if (list.length === 0) return null;
  return (
    <aside aria-label="お知らせ・広告" className="mb-4 grid grid-cols-1 gap-2">
      {list.map((b) => <BannerView key={b.id} b={b} />)}
    </aside>
  );
}

export function BannerView({ b }: { b: Banner }) {
  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {b.imageData && <img src={b.imageData} alt={b.title} className="max-h-40 w-full object-contain" />}
      <span className="flex items-start gap-2 p-3">
        <span className="shrink-0 rounded border border-line px-1 text-[10px] text-muted">PR</span>
        <span className="min-w-0 text-sm">
          <span className="block font-semibold">{b.title}</span>
          {b.body && <span className="block text-xs text-muted">{b.body}</span>}
        </span>
        {b.linkUrl && <span aria-hidden className="ml-auto shrink-0 text-silver">›</span>}
      </span>
    </>
  );
  const cls = "block overflow-hidden rounded-xl border border-line bg-surface";
  return b.linkUrl
    ? <a href={b.linkUrl} target="_blank" rel="noopener noreferrer sponsored" className={cls}>{inner}</a>
    : <div className={cls}>{inner}</div>;
}
