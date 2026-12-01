// Live wish screen ("layar ucapan") for projectors. Skin for the shared Lembar Kabar engine.
// Reads the same wedding.js as the invitation. Without a `guestbook` block (or with `demo: true`,
// or `?demo` in the address) it runs a built-in sample feed so the theme can be previewed.
import wedding from '../../wedding.js'
import { createGuestbook } from '../../vendor/guestbook-client.js'
import { mountLayar } from '../../vendor/guestbook-layar.js'

const q = new URLSearchParams(location.search)
const cfg = wedding.layar || {}
const root = document.querySelector('[data-lk-root]')
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)

const live = !wedding.demo && wedding.guestbook?.url && wedding.guestbook.anonKey ? wedding.guestbook : null
const demo = q.has('demo') || !live

const split = String(wedding.names || '').split(/\s*(?:&|dan)\s*/i)
const partnerA = split[0] || 'Mempelai'
const partnerB = split[1] || ''
document.title = `Layar Ucapan · ${wedding.names || ''}`.trim()
root.querySelectorAll('[data-lk-couple]').forEach((n) => { n.textContent = wedding.names || '' })
const dateEl = root.querySelector('.date')
if (dateEl) dateEl.textContent = wedding.date || ''

/** Fake backend for the sample feed: an active event whose wishes keep arriving. */
function demoFetch() {
  const people = ['Bu Ani', 'Pak Haji Salim', 'Citra', 'Mas Bagus', 'Mbak Laras', 'Dewi & Eko', 'Farah', 'Gilang', 'Hana', 'Keluarga Pak Irfan', 'Rina', 'Mas Dimas']
  const wishes = [
    'Selamat menempuh hidup baru!',
    'Semoga sakinah, mawaddah, warahmah.',
    'Bahagia selalu, ya. Ditunggu undangan berikutnya dari si kecil!',
    'Doa terbaik untuk kalian berdua. Semoga perjalanan rumah tangga kalian selalu lancar dan sampai tujuan dengan bahagia.',
    'Selamat ya! Maaf belum bisa hadir, tapi doa kami menyertai kalian.',
    'Barakallahu lakuma wa baraka alaikuma wa jama\'a bainakuma fii khair. Semoga langgeng sampai kakek nenek.',
    'Alhamdulillah akhirnya sampai di hari bahagia ini. Kami sekeluarga ikut berbahagia dan mendoakan yang terbaik untuk perjalanan kalian berdua. Semoga setiap langkah dimudahkan, setiap perbedaan jadi alasan untuk saling melengkapi, dan setiap hari diisi tawa. Jangan lupa sering-sering pulang ke rumah, ya. Salam sayang dari kami semua.',
    'Semoga rezekinya lancar, anak-anaknya sehat dan pintar, rumah tangganya penuh tawa, dan cintanya tidak pernah pudar walau waktu terus berjalan. Kalau ada waktu, mampir ke rumah kami ya, kami siapkan teh hangat kesukaan kalian. Selamat berbahagia, Ayu dan Raka, kami ikut bahagia sekali melihat kalian akhirnya bersanding di pelaminan setelah perjalanan yang panjang.',
  ]
  const start = Date.now()
  const make = (n) => ({
    id: `demo-${String(n).padStart(4, '0')}`, name: people[n % people.length], body: wishes[n % wishes.length],
    created_at: new Date(start - 900_000 + n * 40_000).toISOString(),
    source: n % 2 ? 'undangan' : 'kiosk', attendance: n % 4 === 3 ? 'tidak' : 'hadir',
  })
  const count = () => 8 + Math.floor((Date.now() - start) / 9000)
  const reply = {
    get_public_event: () => ({ id: 'demo', slug: 'demo', partner_a: partnerA, partner_b: partnerB, event_date: '', venue: '', welcome_text: '', moderation: false, features: { layar: true, embed: true }, active_from: '', active_until: '', state: 'active' }),
    get_public_stats: () => ({ guests: 38 + count() * 2, pax: 70 + count() * 4, wishes: count() }),
    list_public_messages: (a) => ({ items: Array.from({ length: Math.min(count(), a.p_limit || 40) }, (_, i) => make(count() - 1 - i)), next: null }),
  }
  return async (url, init) => {
    const fn = String(url).split('/').pop()
    const args = init && init.body ? JSON.parse(init.body) : {}
    return new Response(JSON.stringify(reply[fn](args)), { status: 200 })
  }
}

const guestbook = demo
  ? createGuestbook({ url: 'https://demo.invalid', anonKey: 'demo', slug: 'demo', fetch: demoFetch() })
  : createGuestbook({ url: live.url, anonKey: live.anonKey, slug: live.slug || wedding.id })

if (demo) root.querySelector('.preview-tag').hidden = false

const labels = {
  hadir: 'Confirmed',
  tidak: 'Tidak hadir',
  loading: 'Menyiapkan layar…',
  empty: 'Belum ada ucapan. Doa pertama dari Anda akan muncul di sini.',
  offline: 'Koneksi terputus, mencoba lagi…',
  closed: 'Layar ini belum bisa dipakai.',
  event_not_found: 'Alamat acara ini belum dikenali. Periksa pengaturan layar.',
  event_not_started: 'Acara ini belum dibuka. Layar ucapan akan menyala saat acara dimulai.',
  event_ended: 'Acara sudah selesai. Terima kasih atas semua doa dan ucapannya.',
  event_archived: 'Acara ini sudah diarsipkan. Terima kasih atas semua doa dan ucapannya.',
  feature_off: 'Layar ucapan belum diaktifkan untuk acara ini.',
}

const mode = q.get('mode') === 'wall' || q.has('wall') ? 'wall' : q.get('mode') === 'spotlight' ? 'spotlight' : cfg.mode === 'wall' ? 'wall' : 'spotlight'
const tune = demo ? { pollMs: 2000, dwellMs: 6500 } : {}

// The engine rewrites the couple from the guestbook event; size the names to fit whatever arrives.
const fitNames = () => root.style.setProperty('--n', String(Math.max(6, (root.querySelector('[data-lk-couple]')?.textContent || '').length)))
fitNames()
new MutationObserver(fitNames).observe(root.querySelector('[data-lk-couple]'), { childList: true, characterData: true, subtree: true })

window.layar = mountLayar({
  guestbook,
  root,
  mode,
  labels,
  pollMs: num(q.get('poll'), num(cfg.pollMs, tune.pollMs || 5000)),
  dwellMs: num(q.get('dwell'), num(cfg.dwellMs, tune.dwellMs || 9000)),
  // layar tegak memuat 1 kolom x 4 kartu, layar mendatar 3 x 3
  wallSize: num(cfg.wallSize, matchMedia('(max-aspect-ratio: 1/1)').matches ? 4 : 9),
  onState: (state, detail) => console.info('layar:', state, detail),
})
