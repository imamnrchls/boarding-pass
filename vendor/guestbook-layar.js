/**
 * Lembar Kabar · mesin layar ucapan untuk template undangan (ES module, tanpa dependensi, tanpa gaya).
 * Template memegang SEMUA markup dan gaya lewat kait (hook) di bawah ini; mesin hanya mengisi isi,
 * mengatur jadwal tampil, dan memberi kelas animasi. Sumber kebenaran ada di repo buku tamu;
 * template menyalin berkas ini apa adanya (byte-identik) bersama guestbook-client.js.
 *
 *   import { createGuestbook } from './guestbook-client.js'
 *   import { mountLayar } from './guestbook-layar.js'
 *   const layar = mountLayar({ guestbook: createGuestbook({ url, anonKey, slug }), root: document.querySelector('[data-lk-root]') })
 *   layar.setMode('wall'); layar.destroy()
 *
 * Kait di dalam `root`:
 *   [data-lk-stage]            wajib; tempat kartu dimasukkan
 *   <template data-lk-card>    kartu yang digandakan per ucapan (bila tidak ada, dipakai kartu bawaan polos)
 *     [data-lk-name] [data-lk-body] [data-lk-time] [data-lk-attendance]   diisi lewat textContent
 *     kartu menerima: data-lk-id, data-source, data-attendance (hadir|tidak, hanya bila ada), data-lk-length (short|medium|long)
 *   [data-lk-couple]  "A & B"; [data-lk-count-guests] [data-lk-count-pax] [data-lk-count-wishes]; [data-lk-status]  teks keadaan
 *   root: data-lk-state = loading|live|empty|offline|closed, data-lk-mode = spotlight|wall
 * Kelas animasi pada kartu: lk-enter -> (bingkai berikutnya) lk-enter lk-in saat masuk; lk-leave (menggantikan lk-enter/lk-in) sebelum dilepas.
 */
import { GuestbookError } from './guestbook-client.js'

const CLOSED = new Set(['event_not_found', 'event_not_started', 'event_ended', 'event_archived', 'feature_off'])

const DEFAULT_LABELS = {
  hadir: 'Hadir',
  tidak: 'Berhalangan hadir',
  loading: 'Menyiapkan layar…',
  live: '',
  empty: 'Belum ada ucapan.',
  offline: 'Koneksi terputus. Mencoba lagi…',
  closed: 'Layar ini belum bisa dipakai.',
  event_not_found: 'Alamat acara ini tidak dikenali.',
  event_not_started: 'Acara ini belum dibuka.',
  event_ended: 'Acara ini sudah selesai.',
  event_archived: 'Acara ini sudah diarsipkan.',
  feature_off: 'Layar ucapan belum aktif untuk acara ini.',
}

const cmpNewest = (a, b) => {
  const d = Date.parse(b.createdAt) - Date.parse(a.createdAt)
  if (d) return d || 0
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}

function defaultFormatTime(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  try { return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) } catch { return d.toTimeString().slice(0, 5) }
}

function lengthBucket(n) { return n <= 90 ? 'short' : n <= 220 ? 'medium' : 'long' }

/** Detik/milidetik CSS (daftar dipisah koma) -> daftar milidetik. */
function parseTimes(v) {
  return String(v || '').split(',').map((x) => {
    const t = x.trim()
    const n = parseFloat(t)
    if (!Number.isFinite(n)) return 0
    return /ms$/.test(t) ? n : n * 1000
  })
}

/** Waktu terlama (durasi + jeda) dari transition dan animation pada elemen; 0 = tidak ada animasi. */
function animationMs(el) {
  let cs
  try { cs = globalThis.getComputedStyle(el) } catch { return 0 }
  if (!cs) return 0
  const longest = (dur, del) => {
    const d = parseTimes(dur); const l = parseTimes(del)
    let m = 0
    d.forEach((x, i) => { m = Math.max(m, x + (l.length ? l[i % l.length] : 0)) })
    return m
  }
  return Math.max(longest(cs.transitionDuration, cs.transitionDelay), longest(cs.animationDuration, cs.animationDelay))
}

export function mountLayar(options = {}) {
  const {
    guestbook: gb, root,
    mode: initialMode = 'spotlight',
    pollMs = 5000, dwellMs = 9000, wallSize = 9,
    statsMs = 15000, historySize = 40, closedRetryMs = 30000, maxBackoffMs = 60000,
    hideCursorMs = 3000, animCapMs = 3000,
    formatTime = defaultFormatTime, onState,
  } = options
  const labels = { ...DEFAULT_LABELS, ...(options.labels || {}) }
  if (!gb || typeof gb.listMessages !== 'function') throw new Error('mountLayar: `guestbook` (hasil createGuestbook) wajib diisi.')
  if (!root || typeof root.querySelector !== 'function') throw new Error('mountLayar: `root` harus berupa Element.')
  const stage = root.matches && root.matches('[data-lk-stage]') ? root : root.querySelector('[data-lk-stage]')
  if (!stage) throw new Error('mountLayar: elemen [data-lk-stage] tidak ditemukan di dalam root.')
  const tpl = root.querySelector('template[data-lk-card]')
  const doc = root.ownerDocument
  const win = doc.defaultView || globalThis

  // ---------------------------------------------------------------- pencatatan timer (agar destroy() bersih)
  const timers = new Set(); const frames = new Set(); const waits = new Set(); const cleanups = []
  const later = (fn, ms) => {
    const h = setTimeout(() => { timers.delete(h); fn() }, ms)
    timers.add(h)
    return h
  }
  const unlater = (h) => { if (h != null) { clearTimeout(h); timers.delete(h) } }
  const frame = (fn) => {
    if (typeof win.requestAnimationFrame !== 'function') { const h = later(fn, 16); return () => unlater(h) }
    const id = win.requestAnimationFrame(() => { frames.delete(id); fn() })
    frames.add(id)
    return () => { win.cancelAnimationFrame(id); frames.delete(id) }
  }
  const mq = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null
  const reduced = () => !!(mq && mq.matches)

  let destroyed = false
  let mode = initialMode === 'wall' ? 'wall' : 'spotlight'
  let state = 'loading'
  let closedReason = null
  let announced = false

  // ---------------------------------------------------------------- slot (hanya textContent)
  const all = (sel) => root.querySelectorAll(sel)
  const setText = (sel, text) => { all(sel).forEach((n) => { n.textContent = text }) }
  const fmtNum = (n) => { try { return Number(n).toLocaleString('id-ID') } catch { return String(n) } }

  function statusText() {
    if (state === 'closed') return labels[closedReason] || labels.closed
    return labels[state] ?? ''
  }

  function setState(next, detail = {}) {
    const changed = !announced || next !== state || next === 'offline' || (next === 'closed' && detail.reason !== closedReason)
    announced = true
    state = next
    closedReason = next === 'closed' ? detail.reason || null : null
    root.setAttribute('data-lk-state', state)
    setText('[data-lk-status]', statusText())
    if (changed && typeof onState === 'function') {
      try { onState(state, { mode, ...detail }) } catch { /* galat di callback tidak boleh menjatuhkan layar */ }
    }
  }

  // ---------------------------------------------------------------- animasi kartu
  function waitAnim(el, done) {
    const ms = animationMs(el)
    if (ms <= 0) { done(); return }
    let over = false; let h = null
    const finish = () => {
      if (over) return
      over = true
      el.removeEventListener('transitionend', onEnd); el.removeEventListener('animationend', onEnd)
      unlater(h); waits.delete(cancel)
      done()
    }
    const onEnd = (e) => { if (e.target === el) finish() }
    const cancel = () => { over = true; el.removeEventListener('transitionend', onEnd); el.removeEventListener('animationend', onEnd); unlater(h) }
    el.addEventListener('transitionend', onEnd); el.addEventListener('animationend', onEnd)
    h = later(finish, Math.min(ms + 150, animCapMs))
    waits.add(cancel)
  }

  function enter(el, index) {
    el.style.setProperty('--lk-i', String(index))
    el.classList.add('lk-enter')
    if (reduced()) { el.classList.add('lk-in'); return }
    if (typeof el.getBoundingClientRect === 'function') el.getBoundingClientRect() // paksa gaya awal terhitung sebelum lk-in
    frame(() => { if (el.isConnected) el.classList.add('lk-in') })
  }

  function leave(el, done) {
    if (reduced()) { el.remove(); done && done(); return }
    el.classList.remove('lk-enter', 'lk-in')
    el.classList.add('lk-leave')
    waitAnim(el, () => { el.remove(); done && done() })
  }

  // ---------------------------------------------------------------- kartu
  function buildCard(m) {
    let card = null
    const first = tpl && tpl.content ? tpl.content.firstElementChild : null
    if (first) card = first.cloneNode(true)
    else {
      card = doc.createElement('article')
      for (const [slot, tag] of [['name', 'strong'], ['body', 'p'], ['time', 'time'], ['attendance', 'span']]) {
        const n = doc.createElement(tag); n.setAttribute(`data-lk-${slot}`, ''); card.append(n)
      }
    }
    const put = (slot, text) => { card.querySelectorAll(`[data-lk-${slot}]`).forEach((n) => { n.textContent = text }) }
    put('name', m.name)
    put('body', m.body)
    put('time', formatTime(m.createdAt))
    card.querySelectorAll('time[data-lk-time]').forEach((n) => { n.setAttribute('datetime', m.createdAt) })
    const att = m.attendance === 'hadir' || m.attendance === 'tidak' ? m.attendance : null
    put('attendance', att ? labels[att] : '')
    card.querySelectorAll('[data-lk-attendance]').forEach((n) => { n.hidden = !att })
    if (att) card.setAttribute('data-attendance', att); else card.removeAttribute('data-attendance')
    card.setAttribute('data-source', m.source || '')
    card.setAttribute('data-lk-id', m.id)
    card.setAttribute('data-lk-length', lengthBucket(String(m.body || '').length))
    return card
  }

  // ---------------------------------------------------------------- data
  let snapshot = []              // ucapan tampil terbaru dulu (hasil poll terakhir)
  let byId = new Map()
  const seen = new Set()
  let firstApplied = false
  let queue = []                 // id ucapan baru yang belum tampil (terbaru dulu)
  let cycle = []                 // sisa putaran riwayat
  const cards = new Map()        // id -> elemen kartu (tidak termasuk yang sedang keluar)

  // ---- spotlight
  let current = null; let shownAt = 0
  let busy = false; let pendingSpot = null
  let dwellTimer = null; let dwellDue = 0

  function pickNext() {
    while (queue.length) {
      const m = byId.get(queue.shift())
      if (m && (!current || m.id !== current.id)) return m
    }
    for (let pass = 0; pass < 2; pass++) {
      if (!cycle.length) cycle = snapshot.map((m) => m.id).filter((id) => !current || id !== current.id)
      while (cycle.length) {
        const m = byId.get(cycle.shift())
        if (m && (!current || m.id !== current.id)) return m
      }
    }
    return null
  }

  function insertSpot(m) {
    if (destroyed) return
    const el = buildCard(m)
    stage.append(el)
    cards.set(m.id, el)
    current = { id: m.id, el }
    shownAt = Date.now()
    cycle = cycle.filter((id) => id !== m.id)
    queue = queue.filter((id) => id !== m.id)
    enter(el, 0)
  }

  function setSpot(m) {
    if (destroyed) return
    if (busy) { pendingSpot = { m }; return }
    if (current && m && current.id === m.id) return
    if (!current) { if (m) insertSpot(m); return }
    const old = current
    current = null
    cards.delete(old.id)
    busy = true
    leave(old.el, () => {
      busy = false
      if (destroyed) return
      const next = pendingSpot ? pendingSpot.m : m
      pendingSpot = null
      if (next && byId.has(next.id)) insertSpot(next)
      else if (next) advance()
    })
  }

  function scheduleDwell(ms = dwellMs) {
    unlater(dwellTimer); dwellTimer = null
    if (destroyed || mode !== 'spotlight' || doc.hidden || state === 'closed') return
    dwellDue = Date.now() + ms
    dwellTimer = later(() => { dwellTimer = null; advance() }, ms)
  }

  function advance() {
    if (destroyed || mode !== 'spotlight') return
    const next = pickNext()
    if (next) setSpot(next)
    else if (current && !byId.has(current.id)) setSpot(null)
    scheduleDwell()
  }

  /** Ucapan baru masuk antrean: tampilkan segera setelah kartu sekarang tampil cukup lama. */
  function expedite() {
    if (destroyed || mode !== 'spotlight' || doc.hidden) return
    if (!current && !busy) { advance(); return }
    const minDwell = Math.min(dwellMs, 3500)
    const wait = Math.max(0, minDwell - (Date.now() - shownAt))
    if (!dwellTimer || dwellDue > Date.now() + wait + 5) scheduleDwell(wait)
  }

  // ---- wall
  function reconcileWall() {
    const want = snapshot.slice(0, wallSize)
    const ids = new Set(want.map((m) => m.id))
    for (const [id, el] of [...cards]) {
      if (!ids.has(id)) { cards.delete(id); leave(el) }
    }
    // kartu baru disisipkan sebelum kartu lama yang lebih tua: urutan DOM = terbaru dulu
    want.forEach((m, i) => {
      if (cards.has(m.id)) return
      const el = buildCard(m)
      let ref = null
      for (let j = i + 1; j < want.length && !ref; j++) ref = cards.get(want[j].id) || null
      cards.set(m.id, el)
      stage.insertBefore(el, ref)
      enter(el, i)
    })
  }

  function clearStage() {
    waits.forEach((c) => c()); waits.clear()
    for (const el of cards.values()) el.remove()
    stage.querySelectorAll('.lk-leave').forEach((n) => n.remove())
    cards.clear(); current = null; busy = false; pendingSpot = null
    unlater(dwellTimer); dwellTimer = null
  }

  function applySnapshot(items) {
    snapshot = [...items].sort(cmpNewest).slice(0, Math.max(historySize, wallSize))
    byId = new Map(snapshot.map((m) => [m.id, m]))
    const fresh = snapshot.filter((m) => !seen.has(m.id))
    snapshot.forEach((m) => seen.add(m.id))
    queue = queue.filter((id) => byId.has(id))
    if (mode === 'spotlight') {
      if (firstApplied && fresh.length) {
        const have = new Set(queue)
        queue = [...queue, ...fresh.map((m) => m.id).filter((id) => !have.has(id))].sort((a, b) => cmpNewest(byId.get(a), byId.get(b)))
      }
      if (current && !byId.has(current.id)) advance()
      else if (!current && !busy) { if (snapshot.length) advance() }
      else if (queue.length) expedite()
    } else {
      reconcileWall()
    }
    firstApplied = true
  }

  // ---------------------------------------------------------------- meta (acara + statistik)
  let metaAt = 0; let haveMeta = false; let wishes = 0
  const renderWishes = () => setText('[data-lk-count-wishes]', fmtNum(Math.max(wishes, snapshot.length)))

  async function loadMeta() {
    const ev = await gb.getEvent()
    if (destroyed) return
    let reason = null
    if (!ev) reason = 'event_not_found'
    else if (ev.state && ev.state !== 'active') reason = `event_${ev.state}`
    else if (ev.features && !(ev.features.layar || ev.features.embed)) reason = 'feature_off'
    if (reason) { goClosed(reason); return }
    if (state === 'closed') setState(snapshot.length ? 'live' : 'loading')
    setText('[data-lk-couple]', `${ev.partnerA} & ${ev.partnerB}`)
    haveMeta = true; metaAt = Date.now()
    try {
      const st = await gb.getStats()
      if (destroyed) return
      setText('[data-lk-count-guests]', fmtNum(st.guests))
      setText('[data-lk-count-pax]', fmtNum(st.pax))
      wishes = st.wishes || 0
      renderWishes()
    } catch (e) {
      if (e instanceof GuestbookError && CLOSED.has(e.reason)) goClosed(e.reason)
      /* galat statistik lain diabaikan: angka lama tetap tampil */
    }
  }

  function goClosed(reason) {
    clearStage()
    snapshot = []; byId = new Map(); queue = []; cycle = []
    haveMeta = false
    setState('closed', { reason })
  }

  // ---------------------------------------------------------------- putaran poll
  let pollTimer = null; let failures = 0; let paused = false

  function schedulePoll(ms) {
    unlater(pollTimer); pollTimer = null
    if (destroyed) return
    if (doc.hidden) { paused = true; return }
    paused = false
    pollTimer = later(runPoll, ms)
  }

  async function runPoll() {
    pollTimer = null
    if (destroyed) return
    let delay = pollMs
    try {
      if (!haveMeta || state === 'closed' || Date.now() - metaAt >= statsMs) await loadMeta()
      if (destroyed) return
      if (state === 'closed') delay = closedRetryMs
      else {
        const page = await gb.listMessages({ limit: Math.max(historySize, wallSize) })
        if (destroyed) return
        failures = 0
        applySnapshot(page.items || [])
        setState(snapshot.length ? 'live' : 'empty')
        if (haveMeta) renderWishes()
      }
    } catch (e) {
      if (destroyed) return
      if (e instanceof GuestbookError && CLOSED.has(e.reason)) { goClosed(e.reason); delay = closedRetryMs }
      else {
        failures++
        delay = Math.min(maxBackoffMs, pollMs * 2 ** failures)
        setState('offline', { error: e, retryInMs: delay })
      }
    }
    schedulePoll(delay)
  }
  // ---------------------------------------------------------------- papan ketik, kursor, visibilitas
  function toggleFullscreen() {
    try {
      if (doc.fullscreenElement) { doc.exitFullscreen && doc.exitFullscreen() }
      else if (doc.documentElement.requestFullscreen) { const p = doc.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}) }
    } catch { /* tidak didukung */ }
  }

  function setMode(next) {
    const m = next === 'wall' ? 'wall' : 'spotlight'
    if (destroyed || m === mode) return
    mode = m
    root.setAttribute('data-lk-mode', mode)
    clearStage()
    queue = []; cycle = []
    if (state === 'closed') return
    if (mode === 'wall') reconcileWall()
    else { advance() }
    if (typeof onState === 'function') { try { onState(state, { mode }) } catch { /* abaikan */ } }
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const t = e.target
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return
    const k = e.key
    if (k === 'f' || k === 'F') { e.preventDefault(); toggleFullscreen() }
    else if (k === 'm' || k === 'M') { e.preventDefault(); setMode(mode === 'spotlight' ? 'wall' : 'spotlight') }
    else if ((k === ' ' || k === 'Spacebar') && mode === 'spotlight') { e.preventDefault(); advance() }
  }

  function onVisibility() {
    if (destroyed) return
    if (doc.hidden) {
      unlater(pollTimer); pollTimer = null; paused = true
      unlater(dwellTimer); dwellTimer = null
    } else if (paused) {
      paused = false
      schedulePoll(0)
      scheduleDwell()
    }
  }

  let cursorTimer = null; const prevCursor = root.style.cursor
  function showCursor() {
    root.style.cursor = prevCursor
    root.removeAttribute('data-lk-idle')
    unlater(cursorTimer)
    cursorTimer = later(() => { root.style.cursor = 'none'; root.setAttribute('data-lk-idle', '') }, hideCursorMs)
  }

  doc.addEventListener('keydown', onKey)
  doc.addEventListener('visibilitychange', onVisibility)
  cleanups.push(() => { doc.removeEventListener('keydown', onKey); doc.removeEventListener('visibilitychange', onVisibility) })
  if (hideCursorMs > 0) {
    root.addEventListener('mousemove', showCursor)
    cleanups.push(() => root.removeEventListener('mousemove', showCursor))
    showCursor()
  }

  // ---------------------------------------------------------------- mulai
  root.setAttribute('data-lk-mode', mode)
  setState('loading')
  schedulePoll(0)

  return {
    setMode,
    destroy() {
      if (destroyed) return
      destroyed = true
      timers.forEach((h) => clearTimeout(h)); timers.clear()
      frames.forEach((id) => win.cancelAnimationFrame && win.cancelAnimationFrame(id)); frames.clear()
      waits.forEach((c) => c()); waits.clear()
      cleanups.forEach((fn) => fn())
      for (const el of cards.values()) el.remove()
      stage.querySelectorAll('.lk-leave').forEach((n) => n.remove())
      cards.clear()
      root.style.cursor = prevCursor
      root.removeAttribute('data-lk-idle'); root.removeAttribute('data-lk-state'); root.removeAttribute('data-lk-mode')
    },
  }
}
