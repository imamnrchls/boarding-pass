import type { Attendance, Guestbook } from './guestbook-client.js'

export type LayarMode = 'spotlight' | 'wall'
/** loading | live | empty | offline | closed (juga ditulis ke root sebagai data-lk-state) */
export type LayarState = 'loading' | 'live' | 'empty' | 'offline' | 'closed'

export interface LayarStateDetail {
  mode: LayarMode
  /** Hanya saat closed: event_not_found | event_not_started | event_ended | event_archived | feature_off */
  reason?: string
  /** Hanya saat offline: galat terakhir dan jeda sebelum percobaan berikut. */
  error?: unknown
  retryInMs?: number
}

export interface LayarOptions {
  /** Hasil createGuestbook() dari guestbook-client.js */
  guestbook: Guestbook
  /** Elemen yang memuat [data-lk-stage] dan (opsional) <template data-lk-card> */
  root: Element
  mode?: LayarMode
  /** Jeda poll ucapan (ms). Bawaan 5000. */
  pollMs?: number
  /** Lama satu ucapan tampil di spotlight (ms). Bawaan 9000. */
  dwellMs?: number
  /** Jumlah ucapan terbaru di mode wall. Bawaan 9. */
  wallSize?: number
  /** Jeda muat ulang acara + statistik (ms). Bawaan 15000. */
  statsMs?: number
  /** Jumlah ucapan terbaru yang disimpan untuk putaran riwayat. Bawaan 40. */
  historySize?: number
  /** Jeda coba ulang saat acara tertutup (ms). Bawaan 30000. */
  closedRetryMs?: number
  /** Batas atas jeda saat galat beruntun (ms). Bawaan 60000. */
  maxBackoffMs?: number
  /** Sembunyikan kursor setelah diam sekian ms; 0 = nonaktif. Bawaan 3000. */
  hideCursorMs?: number
  /** Batas tunggu transitionend/animationend (ms). Bawaan 3000. */
  animCapMs?: number
  /** Format jam di [data-lk-time]. Bawaan: HH.mm lokal id-ID. */
  formatTime?: (iso: string) => string
  /** Ganti teks bawaan: hadir, tidak, loading, live, empty, offline, closed, event_*, feature_off */
  labels?: Partial<Record<Attendance | LayarState | 'event_not_found' | 'event_not_started' | 'event_ended' | 'event_archived' | 'feature_off', string>>
  onState?: (state: LayarState, detail: LayarStateDetail) => void
}

export interface LayarHandle {
  /** Hentikan semua timer dan listener, lepas kartu dan atribut data-lk-* dari root. */
  destroy(): void
  setMode(mode: LayarMode): void
}

export function mountLayar(options: LayarOptions): LayarHandle
