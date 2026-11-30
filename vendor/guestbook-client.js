/**
 * Lembar Kabar · klien buku tamu untuk undangan statis (ES module, tanpa dependensi, tanpa UI).
 * Memanggil RPC Supabase lewat REST: POST {url}/rest/v1/rpc/<fungsi> dengan apikey + Bearer anonKey.
 *
 *   import { createGuestbook } from './guestbook-client.js'
 *   const gb = createGuestbook({ url: 'https://xxx.supabase.co', anonKey: '...', slug: 'nadia-dimas' })
 *   await gb.getEvent(); await gb.getGuest(code); await gb.listMessages({ limit: 20 })
 *   await gb.getSummary(); await gb.getStats(); await gb.submit({ name, wish, attendance: 'hadir', pax: 2, code })
 */

const MESSAGES = {
  event_not_found: 'Alamat acara ini tidak dikenali.',
  event_not_started: 'Buku tamu acara ini belum dibuka.',
  event_ended: 'Acara ini sudah selesai, buku tamu ditutup.',
  event_archived: 'Buku tamu acara ini sudah diarsipkan.',
  feature_off: 'Fitur ini belum aktif untuk acara ini.',
  limit_reached: 'Batas pencatatan tercapai. Mohon hubungi penyelenggara.',
  invalid_code: 'Kode undangan tidak dikenali.',
  network: 'Koneksi terputus. Periksa internet lalu coba lagi.',
  auth: 'Kunci akses (anonKey) tidak valid untuk server ini.',
  missing_fn: 'Fungsi buku tamu belum terpasang di server (jalankan migrasi terbaru).',
  generic: 'Terjadi kendala di server. Coba lagi sebentar.',
}

/** Galat dengan pesan Indonesia siap tampil. `reason` = kode mesin (mis. event_ended, invalid_code, network). */
export class GuestbookError extends Error {
  constructor(message, { reason = 'generic', code = null, status = 0 } = {}) {
    super(message)
    this.name = 'GuestbookError'
    this.reason = reason
    this.code = code
    this.status = status
  }
}

function toError(status, body) {
  const code = body && body.code ? String(body.code) : null
  const msg = body && body.message ? String(body.message) : ''
  if (code === 'LK001' && MESSAGES[msg]) return new GuestbookError(MESSAGES[msg], { reason: msg, code, status })
  if (code === '22023') {
    if (msg === 'invalid_code') return new GuestbookError(MESSAGES.invalid_code, { reason: 'invalid_code', code, status })
    return new GuestbookError(msg || MESSAGES.generic, { reason: 'validation', code, status }) // pesan validasi dari server sudah berbahasa Indonesia
  }
  if (status === 401 || status === 403) return new GuestbookError(MESSAGES.auth, { reason: 'auth', code, status })
  if (code === 'PGRST202' || status === 404) return new GuestbookError(MESSAGES.missing_fn, { reason: 'missing_fn', code, status })
  return new GuestbookError(MESSAGES.generic, { reason: 'generic', code, status })
}

/** 'yes'/'ya'/'hadir' -> 'hadir'; 'no'/'tidak'/'berhalangan' -> 'tidak'; kosong -> null. */
export function normalizeAttendance(value) {
  if (value === undefined || value === null || value === '') return null
  const v = String(value).trim().toLowerCase()
  if (['hadir', 'yes', 'ya', 'true'].includes(v)) return 'hadir'
  if (['tidak', 'no', 'berhalangan', 'false'].includes(v)) return 'tidak'
  throw new GuestbookError('Konfirmasi kehadiran tidak valid.', { reason: 'validation' })
}

function uuid() {
  const c = globalThis.crypto
  if (c && c.randomUUID) return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && c.getRandomValues) c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function fingerprint(obj) {
  const s = JSON.stringify(obj)
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return String(h >>> 0)
}

function defaultStorage() {
  try {
    const ls = globalThis.localStorage
    ls.setItem('__lk_probe', '1'); ls.removeItem('__lk_probe')
    return ls
  } catch {
    const m = new Map()
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
  }
}

export function createGuestbook({ url, anonKey, slug, fetch: fetchImpl, storage } = {}) {
  if (!url || !anonKey || !slug) throw new Error('createGuestbook: url, anonKey, dan slug wajib diisi.')
  const doFetch = fetchImpl || ((...a) => globalThis.fetch(...a))
  const store = storage || defaultStorage()
  const base = String(url).replace(/\/+$/, '') + '/rest/v1/rpc/'
  const s = String(slug).trim().toLowerCase()
  const keyName = `lk:ck:${s}`

  async function rpc(fn, args) {
    let res
    try {
      res = await doFetch(base + fn, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      })
    } catch {
      throw new GuestbookError(MESSAGES.network, { reason: 'network' })
    }
    let body = null
    try { const t = await res.text(); body = t ? JSON.parse(t) : null } catch { /* bukan JSON */ }
    if (!res.ok) throw toError(res.status, body)
    return body
  }

  return {
    /** Data publik acara + status ('active' | 'not_started' | 'ended' | 'archived') + fitur. null bila slug tidak ada. */
    async getEvent() {
      const e = await rpc('get_public_event', { p_slug: s })
      return e && {
        id: e.id, slug: e.slug, partnerA: e.partner_a, partnerB: e.partner_b, eventDate: e.event_date, venue: e.venue,
        welcomeText: e.welcome_text, moderation: e.moderation, features: e.features, activeFrom: e.active_from,
        activeUntil: e.active_until, state: e.state,
      }
    },

    /** Personalisasi ?to=KODE. null bila kode kosong/tidak dikenal di acara ini. */
    async getGuest(code) {
      const c = String(code || '').trim()
      if (!c) return null
      const g = await rpc('get_invitation_guest', { p_slug: s, p_code: c })
      return g && { name: g.name, group: g.group, maxPax: g.max_pax, rsvpStatus: g.rsvp_status, rsvpPax: g.rsvp_pax }
    },

    /** Ucapan yang sudah disetujui, terbaru dulu. Halaman berikut: kirim `next` sebagai { before, beforeId }. */
    async listMessages({ limit = 50, before = null, beforeId = null } = {}) {
      const r = await rpc('list_public_messages', { p_slug: s, p_limit: limit, p_before: before, p_before_id: beforeId })
      return {
        items: (r.items || []).map((m) => ({ id: m.id, name: m.name, body: m.body, createdAt: m.created_at, source: m.source, attendance: m.attendance })),
        next: r.next ? { before: r.next.before, beforeId: r.next.before_id } : null,
      }
    },

    /**
     * Hitungan tanggapan. `total` = semua yang tidak disembunyikan (termasuk yang belum dimoderasi);
     * `visible` = yang disetujui dan tidak disembunyikan (yang benar-benar tampil). Perlu fitur embed.
     * Server lama (sebelum migrasi 0005) tidak mengirim `visible`: nilainya jatuh ke `total`.
     */
    async getSummary() {
      const r = await rpc('get_rsvp_summary', { p_slug: s })
      return { total: r.total, visible: r.visible ?? r.total, hadir: r.hadir, tidak: r.tidak, paxHadir: r.pax_hadir }
    },

    /**
     * Statistik untuk layar ucapan: tamu yang sudah hadir, jumlah orang, dan ucapan yang tampil.
     * Perlu fitur layar ATAU embed (layar saja cukup). `wishes` = 0 bila server belum memakai migrasi 0005.
     */
    async getStats() {
      const r = await rpc('get_public_stats', { p_slug: s })
      return { guests: r.guests ?? 0, pax: r.pax ?? 0, wishes: r.wishes ?? 0 }
    },

    /**
     * Kirim nama + ucapan + kehadiran. `attendance`: 'hadir' | 'tidak' (juga 'yes'/'no'). `code` opsional (kode tamu).
     * Kunci klien dibuat otomatis dan disimpan sampai kiriman berhasil, jadi mengulang kiriman yang sama
     * (mis. setelah koneksi putus) tidak membuat ucapan ganda. Isi berubah -> kunci baru.
     */
    async submit({ name, wish, attendance, pax, code } = {}) {
      const att = normalizeAttendance(attendance)
      const payload = { name: String(name || '').trim(), body: String(wish || '').trim(), att, pax: pax ?? null, code: code ? String(code).trim() : null }
      const fp = fingerprint(payload)
      let key = null
      try {
        const saved = JSON.parse(store.getItem(keyName) || 'null')
        if (saved && saved.fp === fp && saved.key) key = saved.key
      } catch { /* abaikan */ }
      if (!key) {
        key = uuid()
        try { store.setItem(keyName, JSON.stringify({ fp, key })) } catch { /* tanpa penyimpanan: kunci hanya untuk kiriman ini */ }
      }
      const r = await rpc('submit_invitation_response', {
        p_slug: s, p_name: payload.name, p_body: payload.body, p_attendance: att, p_pax: payload.pax, p_code: payload.code, p_client_key: key,
      })
      try { store.removeItem(keyName) } catch { /* abaikan */ }
      return { id: r.id, approved: !!r.approved, awaitingModeration: !!r.awaiting_moderation, duplicate: !!r.duplicate }
    },
  }
}
