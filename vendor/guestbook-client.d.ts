export type Attendance = 'hadir' | 'tidak'
export type EventState = 'active' | 'not_started' | 'ended' | 'archived'

export class GuestbookError extends Error {
  /** event_not_found | event_not_started | event_ended | event_archived | feature_off | limit_reached | invalid_code | validation | network | auth | missing_fn | generic */
  reason: string
  code: string | null
  status: number
}

export interface GuestbookEvent {
  id: string; slug: string; partnerA: string; partnerB: string; eventDate: string; venue: string; welcomeText: string
  moderation: boolean; features: { kiosk: boolean; layar: boolean; qr: boolean; embed: boolean; rsvp: boolean }
  activeFrom: string; activeUntil: string; state: EventState
}
export interface GuestbookGuest { name: string; group: string; maxPax: number; rsvpStatus: Attendance | null; rsvpPax: number | null }
export interface GuestbookMessage { id: string; name: string; body: string; createdAt: string; source: 'kiosk' | 'undangan' | 'admin'; attendance: Attendance | null }
export interface GuestbookCursor { before: string; beforeId: string }

export function normalizeAttendance(value: unknown): Attendance | null

export type Guestbook = ReturnType<typeof createGuestbook>

export function createGuestbook(opts: {
  url: string; anonKey: string; slug: string
  fetch?: typeof fetch
  storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
}): {
  getEvent(): Promise<GuestbookEvent | null>
  getGuest(code: string): Promise<GuestbookGuest | null>
  listMessages(opts?: { limit?: number; before?: string | null; beforeId?: string | null }): Promise<{ items: GuestbookMessage[]; next: GuestbookCursor | null }>
  /** total = semua yang tidak disembunyikan; visible = disetujui dan tidak disembunyikan. Perlu fitur embed. */
  getSummary(): Promise<{ total: number; visible: number; hadir: number; tidak: number; paxHadir: number }>
  /** Statistik layar. Perlu fitur layar atau embed. */
  getStats(): Promise<{ guests: number; pax: number; wishes: number }>
  submit(input: { name: string; wish: string; attendance?: Attendance | 'yes' | 'no' | null; pax?: number | null; code?: string | null }): Promise<{ id: string; approved: boolean; awaitingModeration: boolean; duplicate: boolean }>
}
