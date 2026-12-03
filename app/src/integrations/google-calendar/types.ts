/** Googleカレンダーに書き込む予定(Calendar API の Event の必要部分) */
export interface GEvent {
  summary: string;
  description?: string;
  location?: string;
  start: { dateTime: string; timeZone: "Asia/Tokyo" } | { date: string };
  end: { dateTime: string; timeZone: "Asia/Tokyo" } | { date: string };
  status?: "confirmed" | "tentative" | "cancelled";
  /** PrestLink側のID。重複作成を防ぐ(同じIDは更新扱い) */
  extendedProperties: { private: { prestlinkId: string; prestlinkKind: "order" | "appointment" } };
}
/** 同期先の実装(実接続/試験モード)を差し替えるためのインターフェース */
export interface CalendarSync {
  readonly mode: "dry-run" | "live";
  /** 予定を作成または更新(prestlinkId が同じなら更新)。戻り値はGoogle側のイベントID */
  upsert(calendarId: string, ev: GEvent): Promise<{ eventId: string }>;
  remove(calendarId: string, prestlinkId: string): Promise<void>;
}
