import wedding from '../../wedding.js'

const $ = (id) => document.getElementById(id)
const asset = (file) => new URL('../../assets/' + encodeURIComponent(file), import.meta.url).href
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key.startsWith('data-') || key.startsWith('aria-') || key === 'style') node.setAttribute(key, value)
    else node[key] = value
  }
  node.append(...children.filter(Boolean))
  return node
}
const icon = (id, cls = 'ico') => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', cls)
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', '#i-' + id)
  svg.append(use)
  return svg
}
// Ticket label + plain-language caption (SPEC §5.3: every ticket label has a caption).
const labelled = (label, caption, value, cls = 'field') => el('div', { class: cls },
  el('p', { class: 'label', text: label }),
  el('p', { class: 'caption', text: caption }),
  el('p', { class: 'value', text: value }),
)
const pad = (n) => String(n).padStart(2, '0')
const setText = (selector, text) => document.querySelectorAll(selector).forEach((node) => { node.textContent = text })

/* ---------- derived data ---------- */
const events = [...wedding.events].sort((a, b) => (Date.parse(a.startsAt) || 0) - (Date.parse(b.startsAt) || 0))
const first = events[0]
const initials = (wedding.initials || wedding.names.split(/\s*&\s*/).map((part) => Array.from(part.trim())[0] || '').join(''))
  .toUpperCase().slice(0, 3)
// Day and month as written in the event's own offset (avoids the viewer's time zone).
const isoDay = /^\d{4}-(\d{2})-(\d{2})/.exec(first?.startsAt || '')
const flightNo = initials + (isoDay ? ' ' + isoDay[2] + isoDay[1] : '')
// "09.00–10.00 WIB" → { from: '09.00', to: '10.00 WIB' }; "Pukul 19.00 WIB s.d. selesai" → { from: '19.00 WIB', to: 'Selesai' }.
const splitTime = (time = '') => {
  const [from, to] = time.replace(/^\s*pukul\s+/i, '').split(/\s*(?:[–-]|\bs\.?\s?d\.?|\bsampai\b)\s*/i)
  const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1)
  return to ? { from: from.trim(), to: cap(to.trim()) } : { from: from.trim(), to: '' }
}
const boardingTime = splitTime(first?.time).from || '-'
const route = { from: wedding.route?.from || 'Sendiri', to: wedding.route?.to || 'Bersama' }

/* ---------- cover & text ---------- */
document.title = wedding.names + ' | Undangan Pernikahan'
document.querySelector('meta[name="description"]').content = 'Undangan pernikahan ' + wedding.names + ' · ' + wedding.date + '.'
setText('[data-names]', wedding.names)
setText('[data-initials]', initials)
setText('[data-date]', wedding.shortDate || wedding.date)
setText('[data-flight]', flightNo)
setText('[data-boarding]', boardingTime)
setText('[data-route-from]', route.from)
setText('[data-route-to]', route.to)
// Cover title: the "&" gets its own span so it can be styled; names stay plain text.
for (const heading of document.querySelectorAll('.cover-names, .closing-names')) {
  const parts = wedding.names.split(/\s*&\s*/)
  if (parts.length === 2) heading.replaceChildren(parts[0] + ' ', el('span', { class: 'amp', text: '&' }), ' ' + parts[1])
}

const rawGuest = (new URLSearchParams(location.search).get('to') || '').replace(/\s+/g, ' ').trim().slice(0, 80)
const guestbook = !wedding.demo && wedding.guestbook?.url && wedding.guestbook.anonKey ? wedding.guestbook : null
// With a guestbook, a value shaped like an invite code is looked up first so the page never greets "K7M2QX9P".
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const inviteCode = guestbook && new RegExp(`^(?:[${CODE_ALPHABET}]{6}|[${CODE_ALPHABET}]{8})$`, 'i').test(rawGuest) ? rawGuest.toUpperCase() : null
const guest = inviteCode ? '' : rawGuest
if (guest) $('guest').textContent = guest
setText('[data-guest]', guest || 'Tamu Undangan')

if (wedding.quote) {
  $('quote-text').textContent = wedding.quote.text
  $('quote-source').textContent = wedding.quote.source || ''
} else {
  $('quote-text').textContent = wedding.blessing || ''
}
$('invite-line').textContent = wedding.inviteLine || wedding.welcome
$('closing-text').textContent = wedding.closing || ''

/* ---------- crew ---------- */
const roleOf = (partner, index) => partner.role === 'groom' || partner.role === 'bride' ? partner.role : (index === 0 ? 'bride' : 'groom')
const crew = wedding.couple.map((partner, index) => ({ ...partner, role: roleOf(partner, index) }))
  .sort((a, b) => (a.role === 'groom' ? 0 : 1) - (b.role === 'groom' ? 0 : 1))
const showPhotos = wedding.showCouplePhotos !== false
// Crew ID card (landscape, like a real badge): airline strip, photo + details, role-coloured footer band.
crew.forEach((partner, index) => {
  const groom = partner.role === 'groom'
  const words = partner.name.trim().split(/\s+/)
  const photo = el('figure', { class: 'crew-photo' })
  if (showPhotos && partner.portrait) photo.append(el('img', { src: asset(partner.portrait), alt: partner.name, loading: 'lazy', width: 300, height: 428 }))
  else photo.append(el('span', { class: 'monogram', text: Array.from(words[0] || '')[0]?.toUpperCase() || '', 'aria-hidden': 'true' }))
  const info = el('div', { class: 'id-info' },
    el('p', { class: 'label', text: groom ? 'CAPTAIN' : 'CO-PILOT' }),
    el('p', { class: 'caption', text: groom ? 'Mempelai Pria' : 'Mempelai Wanita' }),
    // First name large, the rest small and tracked; one heading with the full name for screen readers.
    el('h3', { 'aria-label': partner.name }, el('span', { class: 'first', text: words[0] }), el('span', { class: 'rest', text: words.slice(1).join(' ') })),
    partner.family && el('p', { class: 'family', text: partner.family }),
  )
  const handle = partner.instagram?.replace(/^@/, '').trim()
  if (handle && /^[\w.]{1,30}$/.test(handle)) {
    const link = el('a', { class: 'social', href: 'https://www.instagram.com/' + handle + '/', target: '_blank', rel: 'noopener', 'aria-label': 'Instagram ' + partner.name })
    link.append(icon('camera'), '@' + handle)
    info.append(link)
  }
  const card = el('article', { class: 'crew-card reveal ' + partner.role },
    el('p', { class: 'id-head', 'aria-hidden': 'true' }, el('span', { text: initials + ' AIRLINES' }), el('span', { text: 'FLIGHT CREW' })),
    el('div', { class: 'id-body' }, photo, info),
    el('p', { class: 'id-foot', 'aria-hidden': 'true' },
      el('span', { text: 'ID ' + initials + '-' + pad(index + 1) }),
      el('span', { text: 'ISSUED ' + (wedding.shortDate || '') }),
    ),
  )
  if (index > 0) $('couple').append(el('p', { class: 'crew-amp', 'aria-hidden': 'true', text: '&' }))
  $('couple').append(card)
})

/* ---------- itinerary ---------- */
$('route-from').textContent = route.from
$('route-to').textContent = route.to
const grid = $('flight-grid')
grid.append(
  labelled('FLIGHT', 'Nomor', flightNo),
  labelled('DATE', 'Tanggal', wedding.shortDate || wedding.date),
  labelled('BOARDING', 'Jam Mulai', boardingTime),
  labelled('GATE', 'Lokasi Acara', first?.venue || '-', 'field gate'),
  labelled('SEAT', 'Tempat Duduk', 'VIP', 'field seat'),
)

if (wedding.attendanceNote) {
  $('attendance-note').append(icon('info'), el('span', { text: wedding.attendanceNote }))
  $('attendance-note').hidden = false
}
const mapLink = (event) => {
  const pin = event.mapPin && /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(event.mapPin)
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(pin ? event.mapPin : event.mapQuery || event.venue + ', ' + event.address)
}
const stamp = (time) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '')
const icsText = (value) => String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
function icsFile(event, start, end) {
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lembar Kabar//Boarding Pass//ID', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    'UID:' + wedding.id + '-' + start + '@lembarkabar.web.id',
    'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(end),
    'SUMMARY:' + icsText(event.title + ' · ' + wedding.names),
    'LOCATION:' + icsText(event.venue + ', ' + event.address),
    'URL:' + location.origin + location.pathname,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(body)
}
const duration = (ms) => {
  const minutes = Math.round(ms / 60000)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && h + ' jam', m && m + ' menit'].filter(Boolean).join(' ')
}
events.forEach((event, index) => {
  const start = Date.parse(event.startsAt)
  const end = Date.parse(event.endsAt)
  const previousEnd = Date.parse(events[index - 1]?.endsAt)
  if (index > 0 && start > previousEnd) {
    $('events').append(el('div', { class: 'transit' }, el('p', {},
      el('span', { class: 'label', text: 'TRANSIT' }),
      el('span', { class: 'caption', text: 'Jeda ' + duration(start - previousEnd) }),
    )))
  }
  const time = splitTime(event.time)
  const segment = el('article', { class: 'segment reveal' },
    el('p', { class: 'segment-head', 'aria-hidden': 'true' },
      el('span', { text: 'SEGMENT ' + (index + 1) + ' / ' + events.length }),
      el('span', { text: flightNo + (events.length > 1 ? String.fromCharCode(65 + index) : '') }),
    ),
    el('div', { class: 'segment-body' },
      el('h3', { text: event.title }),
      el('p', { class: 'segment-date' }, icon('cal'), el('span', { text: event.date })),
      el('div', { class: 'segment-times' + (time.to ? '' : ' single') },
        labelled('BOARDING', 'Mulai', time.from, 'field from'),
        time.to && el('span', { class: 'route-line', 'aria-hidden': 'true' }, icon('plane', '')),
        time.to && labelled('LANDING', 'Selesai', time.to, 'field to'),
      ),
      el('div', { class: 'segment-gate' },
        el('span', { class: 'gate-pin', 'aria-hidden': 'true' }, icon('pin', '')),
        el('div', {},
          el('p', { class: 'label', text: 'GATE' }),
          el('p', { class: 'caption', text: 'Lokasi Acara' }),
          el('p', { class: 'value', text: event.venue }),
          el('address', { text: event.address }),
        ),
      ),
    ),
  )
  const actions = el('div', { class: 'actions' })
  const map = el('a', { class: 'btn btn-primary small', href: mapLink(event), target: '_blank', rel: 'noopener', 'aria-label': 'Buka lokasi ' + event.title + ' di Google Maps' })
  map.append(icon('pin'), 'Arahkan ke Gate (Maps)')
  actions.append(map)
  if (Number.isFinite(start) && end > start) {
    const gcal = el('a', {
      class: 'btn btn-ghost small', target: '_blank', rel: 'noopener', 'aria-label': 'Simpan ' + event.title + ' ke Google Calendar',
      href: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
        action: 'TEMPLATE', text: event.title + ' · ' + wedding.names, dates: stamp(start) + '/' + stamp(end), location: event.venue + ', ' + event.address,
      }),
    })
    gcal.append(icon('cal'), 'Google Calendar')
    const ics = el('a', { class: 'btn btn-ghost small', href: icsFile(event, start, end), download: wedding.id + '-' + (index + 1) + '.ics', 'aria-label': 'Unduh ' + event.title + ' sebagai file kalender' })
    ics.append(icon('cal'), 'File .ics')
    actions.append(gcal, ics)
  }
  segment.append(actions)
  $('events').append(segment)
})

const dress = wedding.dressCode
if (dress && (dress.note || dress.colors?.length)) {
  $('dress').hidden = false
  $('dress-note').textContent = dress.note || ''
  // colors: '#hex' or { color: '#hex', name: 'Krem' }. Names are shown and read out; a bare hex only gets a position.
  const colors = (dress.colors || []).map((item) => typeof item === 'string' ? { color: item } : item)
    .filter((item) => /^#[0-9a-f]{3,8}$/i.test(item?.color || ''))
  colors.forEach((item, index) => {
    $('dress-colors').append(el('li', { style: '--c:' + item.color + ';--r:' + [-4, 3, -2, 4, -3][index % 5] + 'deg' },
      el('span', { class: 'chip-color', 'aria-hidden': 'true' }),
      el('span', { class: item.name ? 'chip-name' : 'sr-only', text: item.name || 'Warna ' + (index + 1) }),
    ))
  })
  $('dress-colors').hidden = !colors.length
}

/* ---------- countdown ---------- */
const starts = events.map(({ startsAt }) => Date.parse(startsAt)).filter(Number.isFinite)
const ends = events.map(({ endsAt }) => Date.parse(endsAt)).filter(Number.isFinite)
const target = Math.min(...starts)
const finish = Math.max(...ends, target)
function countdownDone(now) {
  $('countdown').hidden = true
  const done = $('countdown-done')
  done.hidden = false
  done.textContent = now < finish ? 'Acara sedang berlangsung' : 'Acara telah berlangsung'
}
if (Number.isFinite(target)) {
  const box = $('countdown')
  let timer
  const tick = () => {
    const now = Date.now()
    const left = Math.floor((target - now) / 1000)
    if (left <= 0) {
      clearInterval(timer)
      return countdownDone(now)
    }
    box.hidden = false
    const parts = { days: Math.floor(left / 86400), hours: Math.floor(left / 3600) % 24, minutes: Math.floor(left / 60) % 60, seconds: left % 60 }
    for (const [unit, value] of Object.entries(parts)) {
      const cell = box.querySelector(`[data-unit="${unit}"]`)
      if (cell.textContent === pad(value)) continue
      cell.textContent = pad(value)
      if (reducedMotion) continue
      cell.classList.remove('flip')
      void cell.offsetWidth // restart the flap animation
      cell.classList.add('flip')
    }
  }
  tick()
  if (target > Date.now()) timer = setInterval(tick, 1000)
}

/* ---------- route & gallery ---------- */
const story = wedding.story || []
story.forEach((chapter, index) => {
  $('chapters').append(el('li', { class: 'stop reveal' },
    el('span', { class: 'stop-no', 'aria-hidden': 'true', text: pad(index + 1) }),
    el('div', { class: 'stop-card' },
      el('p', { class: 'stop-top' },
        el('span', { class: 'label', text: 'TRANSIT ' + (index + 1) }),
        chapter.date && el('span', { class: 'stop-date', text: chapter.date }),
      ),
      chapter.city && el('p', { class: 'stop-city' }, icon('pin'), el('span', { text: chapter.city })),
      el('h3', { text: chapter.title }),
      el('p', { text: chapter.text }),
    ),
  ))
})
setText('[data-date-full]', wedding.date)
const photos = wedding.photos || []
$('story-block').hidden = !story.length
$('gallery-block').hidden = !photos.length
$('route').hidden = !story.length && !photos.length
$('tab-route').hidden = $('route').hidden

const viewer = $('viewer')
let current = 0
let opener
function show(index) {
  current = (index + photos.length) % photos.length
  $('viewer-img').src = asset(photos[current].file)
  $('viewer-img').alt = photos[current].alt
  $('viewer-pos').textContent = current + 1 + ' / ' + photos.length
}
photos.forEach((photo, index) => {
  // First photo is featured full-width; the last one too when the rest would leave it alone on a row.
  const wide = index === 0 || (index === photos.length - 1 && photos.length % 2 === 0)
  const link = el('a', { class: 'photo' + (wide ? ' wide' : ''), href: asset(photo.file), 'aria-label': 'Lihat foto: ' + photo.alt, style: '--tilt:' + (wide ? [-1, 1][index % 2] : [-3, 2, -1.5, 3, -2.5, 1][index % 6]) + 'deg' },
    el('img', { src: asset(photo.file), alt: photo.alt, loading: 'lazy', decoding: 'async' }))
  if (wide) link.firstChild.addEventListener('load', ({ target }) => link.classList.toggle('portrait', target.naturalHeight > target.naturalWidth), { once: true })
  link.addEventListener('click', (event) => {
    if (typeof viewer.showModal !== 'function' || event.metaKey || event.ctrlKey) return
    event.preventDefault()
    opener = link
    show(index)
    viewer.showModal()
  })
  $('photos').append(link)
})
$('viewer-close').addEventListener('click', () => viewer.close())
$('viewer-prev').addEventListener('click', () => show(current - 1))
$('viewer-next').addEventListener('click', () => show(current + 1))
viewer.addEventListener('click', (event) => { if (event.target === viewer) viewer.close() })
viewer.addEventListener('close', () => opener?.focus({ preventScroll: true }))
viewer.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') show(current - 1)
  if (event.key === 'ArrowRight') show(current + 1)
})

/* ---------- gift baggage ---------- */
const accounts = wedding.giftAccounts || []
if (accounts.length || wedding.giftAddress) {
  $('gift').hidden = false
  $('gift-text').textContent = wedding.gift || ''
  // Luggage tag: coloured side strip with a bag code, main panel with the details, barcode + action at the foot.
  const tag = (index, label, caption, value, holder, action) => el('div', { class: 'tag reveal' },
    el('div', { class: 'tag-side', 'aria-hidden': 'true' }, el('span', { text: 'BAG ' + pad(index + 1) })),
    el('div', { class: 'tag-main' },
      el('p', { class: 'label', text: label }),
      el('p', { class: 'caption', text: caption }),
      el('p', { class: 'value number', text: value }),
      el('p', { class: 'holder', text: holder }),
      el('div', { class: 'tag-foot' }, el('span', { class: 'barcode', 'aria-hidden': 'true' }), action),
    ),
  )
  accounts.forEach((account, index) => {
    const copy = el('button', { class: 'btn btn-ghost small copy', type: 'button', 'aria-label': 'Salin nomor ' + account.bank })
    const setLabel = (text) => copy.replaceChildren(icon('copy'), text)
    setLabel('Salin')
    copy.addEventListener('click', async () => {
      const digits = account.number.replace(/\s+/g, '')
      try {
        await navigator.clipboard.writeText(digits)
        setLabel('Tersalin ✓')
        copy.classList.add('done')
      } catch {
        setLabel(digits)
      }
      setTimeout(() => { setLabel('Salin'); copy.classList.remove('done') }, 2200)
    })
    $('gift-list').append(tag(index, 'BAGGAGE TAG', account.bank, account.number, 'a.n. ' + account.holder, copy))
  })
  if (wedding.giftAddress) {
    const delivery = tag(accounts.length, 'DELIVERY', 'Alamat kirim kado', wedding.giftAddress.recipient, wedding.giftAddress.address, null)
    delivery.classList.add('delivery')
    $('gift-list').append(delivery)
  }
}

/* ---------- check-in (RSVP) & flight log ---------- */
const form = $('reply')
const status = $('reply-status')
const send = $('reply-send')
const endpoint = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(wedding.rsvpEndpoint || '') ? wedding.rsvpEndpoint : ''
const local = !endpoint && wedding.demo
const storeKey = 'invitation:rsvp:' + wedding.id
const doneKey = 'invitation:rsvp-done:' + wedding.id
const store = {
  read() { try { return JSON.parse(localStorage.getItem(storeKey)) || [] } catch { return [] } },
  write(list) { localStorage.setItem(storeKey, JSON.stringify(list.slice(0, 50))) },
}
if (wedding.replyBy) {
  $('reply-by').append(icon('cal'), el('span', { text: 'Mohon konfirmasi sebelum ' + wedding.replyBy + '.' }))
  $('reply-by').hidden = false
}
if (guest) form.elements.name.value = guest.slice(0, 60)

const ago = (time) => {
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000))
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return minutes + ' menit lalu'
  if (minutes < 1440) return Math.round(minutes / 60) + ' jam lalu'
  return Math.round(minutes / 1440) + ' hari lalu'
}
const logTime = (time) => {
  const date = new Date(time)
  return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}
const attLabel = { y: 'Hadir', m: 'Ragu', n: 'Tidak hadir' }
function renderLog({ wishes, counts }) {
  $('log-block').hidden = false
  if (counts) {
    $('tally').hidden = false
    for (const key of ['y', 'm', 'n']) $('count-' + key).textContent = counts[key] || 0
  }
  const list = $('wishes')
  list.replaceChildren()
  const shown = wishes.filter((w) => w.msg).slice(0, 50)
  if (!shown.length) list.append(el('li', { class: 'empty' }, icon('plane'), el('span', { text: 'Belum ada ucapan. Jadilah yang pertama.' })))
  for (const wish of shown) {
    list.append(el('li', { class: 'att-' + wish.att },
      el('span', { class: 'avatar', 'aria-hidden': 'true', text: Array.from(String(wish.name).trim())[0]?.toUpperCase() || '?' }),
      el('div', { class: 'log-body' },
        el('p', { class: 'log-head' },
          el('strong', { text: wish.name }),
          el('span', { class: 'badge ' + wish.att, text: attLabel[wish.att] || '' }),
        ),
        el('p', { class: 'log-msg', text: wish.msg }),
        el('time', { dateTime: new Date(wish.ts).toISOString(), title: logTime(wish.ts), text: ago(wish.ts) }),
      ),
    ))
  }
}
const countOf = (list) => list.reduce((acc, w) => ({ ...acc, [w.att]: (acc[w.att] || 0) + 1 }), {})

async function request(options = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    // text/plain keeps this a simple request (no CORS preflight), which Apps Script web apps accept.
    const response = await fetch(endpoint + (options.method ? '' : '?t=' + Date.now()), { ...options, cache: 'no-store', redirect: 'follow', signal: controller.signal })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}
async function loadLog() {
  if (local) return renderLog({ wishes: store.read(), counts: countOf(store.read()) })
  try {
    const data = await request()
    if (Array.isArray(data.wishes)) renderLog(data)
  } catch {
    // Reading wishes is non-essential; keep the section hidden.
  }
}
function showStamp(animate) {
  $('stamp').hidden = false
  $('stamp').classList.toggle('pop', animate && !reducedMotion)
  if (animate) $('stamp').scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })
}
try { if (localStorage.getItem(doneKey)) showStamp(false) } catch {}

let rsvpOff = false // guestbook event without the RSVP feature: no attendance, no party size
const syncGuests = () => {
  const att = form.elements.att.value
  $('guests-field').hidden = rsvpOff || att === 'n'
}
form.addEventListener('change', syncGuests)
const syncCount = () => { $('msg-len').textContent = form.elements.msg.value.length }
form.elements.msg.addEventListener('input', syncCount)

function validate() {
  const name = form.elements.name.value.trim()
  const att = form.elements.att.value
  $('e-name').hidden = Boolean(name)
  $('e-att').hidden = Boolean(att)
  form.elements.name.setAttribute('aria-invalid', String(!name))
  if (!name) form.elements.name.focus()
  else if (!att) form.querySelector('input[name="att"]').focus()
  return name && att ? { name, att } : null
}

/* ---------- shared guestbook (Lembar Kabar) ----------
   Optional. With a `guestbook` block in wedding.js (and demo: false) the check-in form writes to the shared
   guestbook instead of Apps Script: one list for every guest, moderation and export for the couple, and a
   check-in QR for the kiosk. The guestbook only knows hadir / tidak hadir, so "Masih ragu" is hidden. */
const GB_PAGE = 50
const GB_POLL = 30000
const GB_CLOSED = {
  event_not_started: 'Buku tamu belum dibuka. Silakan kembali lagi nanti.',
  event_ended: 'Acara telah selesai dan konfirmasi tidak lagi diterima. Terima kasih atas doa Anda.',
  event_archived: 'Buku tamu telah ditutup. Terima kasih atas doa dan ucapan Anda.',
  feature_off: 'Formulir konfirmasi belum tersedia untuk undangan ini.',
  event_not_found: 'Buku tamu untuk undangan ini belum tersedia.',
}
async function startGuestbook({ url, anonKey, slug = wedding.id, appUrl }) {
  const ticket = form.closest('.ticket')
  const closed = $('reply-closed')
  const unavailable = (message) => {
    ticket.hidden = true
    closed.textContent = message
    closed.hidden = false
  }
  let gb
  try {
    gb = (await import('../../vendor/guestbook-client.js')).createGuestbook({ url, anonKey, slug })
  } catch {
    return unavailable('Formulir konfirmasi belum tersedia.')
  }
  let code = null
  let rsvp = false
  let sending = false
  let watching = false

  const greet = (name) => {
    $('guest').textContent = name
    setText('[data-guest]', name)
    form.elements.name.value = name.slice(0, 60)
  }
  const toLog = (items) => items.map((item) => ({ name: item.name, att: { hadir: 'y', tidak: 'n' }[item.attendance] || '', msg: item.body, ts: Date.parse(item.createdAt) || Date.now() }))
  async function refresh() {
    const [page, summary] = await Promise.allSettled([gb.listMessages({ limit: GB_PAGE }), gb.getSummary()])
    if (page.status !== 'fulfilled') return
    renderLog({ wishes: toLog(page.value.items), counts: rsvp && summary.status === 'fulfilled' ? { y: summary.value.hadir, m: 0, n: summary.value.tidak } : undefined })
  }

  async function showCheckin(guestInfo) {
    try {
      const { default: qrcode } = await import('../../vendor/qrcode.mjs')
      // The kiosk scanner accepts the raw code or a /<slug>/u/<code> link; a link needs the guestbook site's address.
      const qr = qrcode(0, 'M')
      qr.addData(appUrl ? appUrl.replace(/\/+$/, '') + '/' + slug + '/u/' + code : code)
      qr.make()
      const size = qr.getModuleCount()
      const quiet = 4
      const ns = 'http://www.w3.org/2000/svg'
      const svg = document.createElementNS(ns, 'svg')
      svg.setAttribute('class', 'ci-qr')
      svg.setAttribute('viewBox', `0 0 ${size + quiet * 2} ${size + quiet * 2}`)
      svg.setAttribute('shape-rendering', 'crispEdges')
      svg.setAttribute('role', 'img')
      svg.setAttribute('aria-label', 'Kode QR check-in untuk ' + guestInfo.name)
      const back = document.createElementNS(ns, 'rect')
      back.setAttribute('width', '100%')
      back.setAttribute('height', '100%')
      back.setAttribute('fill', '#fff')
      const dots = document.createElementNS(ns, 'path')
      let d = ''
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) if (qr.isDark(row, col)) d += `M${col + quiet} ${row + quiet}h1v1h-1z`
      dots.setAttribute('d', d)
      dots.setAttribute('fill', '#1d2433')
      svg.append(back, dots)
      ticket.after(el('aside', { class: 'checkin-card', id: 'checkin-card', 'aria-labelledby': 'ci-title' }, svg,
        el('div', { class: 'ci-text' },
          el('strong', { id: 'ci-title', text: 'KODE CHECK-IN' }),
          el('span', { class: 'ci-code', text: code }),
          el('p', { text: 'Tunjukkan kode ini kepada penerima tamu di lokasi acara.' }))))
    } catch { /* the card is a convenience; the form still works */ }
  }

  function guestOptions(max, chosen) {
    const top = Math.min(max, 20)
    const select = form.elements.guests
    select.replaceChildren(...Array.from({ length: top }, (_, i) => el('option', { text: String(i + 1) })))
    select.value = String(Math.min(Math.max(chosen || 1, 1), top))
    $('guests-field').querySelector('.caption').textContent = 'Jumlah tamu (1–' + top + ')'
  }

  // Refresh while the section is on screen, never while it is hidden.
  function watch() {
    if (watching) return
    watching = true
    let visible = typeof IntersectionObserver !== 'function'
    setInterval(() => { if (visible && !document.hidden) refresh() }, GB_POLL)
    if (!visible) new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }).observe($('checkin'))
  }

  async function boot() {
    const [event, found] = await Promise.allSettled([gb.getEvent(), inviteCode ? gb.getGuest(inviteCode) : null])
    if (event.status === 'rejected') return unavailable(event.reason?.message || 'Terjadi kendala. Muat ulang halaman ini sebentar lagi.')
    const info = event.value
    if (!info) return unavailable(GB_CLOSED.event_not_found)
    const known = found.status === 'fulfilled' ? found.value : null
    if (known) {
      code = inviteCode
      greet(known.name)
    }
    if (info.state !== 'active' || info.features?.embed === false) {
      return unavailable(GB_CLOSED[info.state === 'active' ? 'feature_off' : 'event_' + info.state] || GB_CLOSED.feature_off)
    }
    rsvp = Boolean(info.features?.rsvp)
    rsvpOff = !rsvp
    form.querySelector('.choice-m').hidden = true
    form.querySelector('fieldset').hidden = !rsvp
    form.elements.att.forEach((radio) => { radio.required = rsvp })
    guestOptions(known?.maxPax > 0 ? known.maxPax : 5, known?.rsvpPax)
    if (rsvp && known?.rsvpStatus) form.elements.att.value = known.rsvpStatus === 'hadir' ? 'y' : 'n'
    syncGuests()
    // A wish is required in the guestbook.
    form.elements.msg.required = true
    form.querySelector('.msg-field .caption').textContent = 'Ucapan & doa'
    document.querySelector('.tally-cells .m').hidden = true
    await refresh()
    // Kartu QR hanya untuk paket yang menyertakan QR undangan (fitur `qr` di buku tamu).
    if (known && info.features?.qr !== false) showCheckin(known)
    watch()
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (sending || send.disabled) return
    if (form.elements.website.value) return // honeypot: silently ignore bots
    const name = form.elements.name.value.trim()
    const att = rsvp ? form.elements.att.value : ''
    const wish = form.elements.msg.value.trim()
    $('e-name').hidden = Boolean(name)
    $('e-att').hidden = !rsvp || Boolean(att)
    form.elements.name.setAttribute('aria-invalid', String(!name))
    if (!name) return form.elements.name.focus()
    if (rsvp && !att) return form.querySelector('input[name="att"]').focus()
    if (!wish) {
      status.className = 'status error'
      status.textContent = 'Ucapan wajib diisi.'
      return form.elements.msg.focus()
    }
    sending = true
    send.disabled = true
    status.className = 'status'
    status.textContent = 'Mengirim…'
    try {
      // Retrying the same content reuses the client's idempotency key, so a lost response never doubles a wish.
      const result = await gb.submit({
        name, wish, code,
        attendance: rsvp ? { y: 'hadir', n: 'tidak' }[att] : null,
        pax: rsvp && att === 'y' ? Number(form.elements.guests.value) || 1 : null,
      })
      try { localStorage.setItem(doneKey, '1') } catch {}
      status.className = 'status ok'
      status.textContent = 'Terima kasih, konfirmasi Anda sudah kami terima.' + (result.awaitingModeration ? ' Ucapan Anda akan tampil setelah ditinjau oleh kedua mempelai.' : '')
      form.elements.msg.value = ''
      syncCount()
      showStamp(true)
      refresh()
    } catch (error) {
      status.className = 'status error'
      if (error.reason !== 'event_not_found' && GB_CLOSED[error.reason]) {
        unavailable(GB_CLOSED[error.reason])
        status.textContent = ''
      } else if (error.reason === 'invalid_code') {
        code = null
        $('checkin-card')?.remove()
        status.textContent = error.message + ' Silakan kirim sekali lagi.'
      } else {
        status.textContent = error.message || 'Gagal mengirim, coba lagi.'
      }
    } finally {
      sending = false
      send.disabled = false
    }
  })

  boot()
}

if (guestbook) startGuestbook(guestbook)
else if (!endpoint && !wedding.demo) {
  form.closest('.ticket').hidden = true
  $('reply-closed').hidden = false
} else {
  $('demo-note').hidden = !local
  loadLog()
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (send.disabled) return
    const valid = validate()
    if (!valid) return
    if (form.elements.website.value) return // honeypot: silently ignore bots
    const guests = valid.att === 'n' ? 0 : Math.min(5, Math.max(1, Number(form.elements.guests.value) || 1))
    const entry = { ts: Date.now(), name: valid.name, att: valid.att, guests, msg: form.elements.msg.value.trim().slice(0, 500) }
    send.disabled = true
    status.className = 'status'
    status.textContent = 'Mengirim…'
    try {
      if (local) {
        store.write([entry, ...store.read()])
      } else {
        const result = await request({ method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(entry) })
        if (!result?.ok) throw new Error(result?.error || 'rejected')
      }
      try { localStorage.setItem(doneKey, '1') } catch {}
      status.className = 'status ok'
      status.textContent = 'Terima kasih, konfirmasi Anda sudah kami terima.'
      form.elements.msg.value = ''
      syncCount()
      showStamp(true)
      loadLog()
    } catch {
      status.className = 'status error'
      status.textContent = 'Gagal mengirim, coba lagi.'
    } finally {
      send.disabled = false
    }
  })
}

/* ---------- music ---------- */
let player
const music = $('music')
{
  player = new Audio(wedding.music
    ? asset(wedding.music)
    : new URL('./assets/goldberg.mp3', import.meta.url).href)
  player.addEventListener('playing', () => window.showMusicCredit(music, player.src))
  player.loop = true
  player.preload = 'none'
  player.volume = 0.6
  const sync = () => {
    music.setAttribute('aria-pressed', String(!player.paused))
    music.setAttribute('aria-label', player.paused ? 'Putar musik' : 'Jeda musik')
  }
  player.addEventListener('play', sync)
  player.addEventListener('pause', sync)
  music.addEventListener('click', () => (player.paused ? player.play().catch(() => {}) : player.pause()))
}

/* ---------- reveals, active tab, take-off ---------- */
function watchScroll() {
  const reveals = document.querySelectorAll('.reveal, #penutup')
  if (reducedMotion || typeof IntersectionObserver !== 'function') {
    reveals.forEach((node) => node.classList.add('in'))
  } else {
    document.body.classList.add('motion')
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('in')
        io.unobserve(entry.target)
      }
    }, { threshold: .15, rootMargin: '0px 0px -5% 0px' })
    reveals.forEach((node) => io.observe(node))
  }
  if (typeof IntersectionObserver !== 'function') return
  const tabs = [...document.querySelectorAll('.tabs a')]
  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      for (const tab of tabs) {
        if (tab.hash === '#' + entry.target.id) tab.setAttribute('aria-current', 'true')
        else tab.removeAttribute('aria-current')
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' })
  for (const tab of tabs) {
    const target = document.querySelector(tab.hash)
    if (target) spy.observe(target)
  }
}

/* ---------- gate / opener ---------- */
const cover = $('sampul')
const main = $('isi')
function begin() {
  document.body.classList.remove('locked')
  document.body.classList.add('opened')
  main.inert = false
  if (player) music.hidden = false
  watchScroll()
}
function finishOpening() {
  cover.hidden = true
  $('crew').focus({ preventScroll: true })
}
const shortcut = location.hash && document.getElementById(location.hash.slice(1))
if (shortcut && shortcut !== cover) {
  // Returning guests (e.g. ?to=…#itinerary on the day) go straight to the section.
  cover.hidden = true
  begin()
  requestAnimationFrame(() => shortcut.scrollIntoView())
} else {
  main.inert = true
  scrollTo(0, 0)
  $('open-invitation').addEventListener('click', () => {
    player?.play().catch(() => {}) // the tap is the user gesture that unlocks audio
    begin()
    if (reducedMotion) return finishOpening()
    cover.classList.add('opening')
    const skip = $('skip-opener')
    skip.hidden = false
    let done = false
    const end = () => { if (!done) { done = true; finishOpening() } }
    skip.addEventListener('click', end, { once: true })
    cover.addEventListener('animationend', (event) => { if (event.target === cover) end() })
    setTimeout(end, 1800) // safety net if animationend never fires
  }, { once: true })
}
