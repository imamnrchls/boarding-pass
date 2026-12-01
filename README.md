# Boarding Pass

Tema undangan pernikahan digital Lembar Kabar bertema tiket pesawat. Polanya sama dengan `olive-motion` dan `betawi-motion`: tema di `templates/`, data per pasangan di `events/`, tanpa framework atau dependency.

## Jalankan lokal

Node.js 20+.

```sh
node build.mjs
python3 -m http.server 8000 --directory dist
```

Buka http://localhost:8000/?to=Ibu%20Dewi. Nama tamu dari `?to` hanya untuk sapaan, bukan autentikasi. Tambahkan `#itinerary` untuk langsung ke jadwal & lokasi tanpa cover.

## Struktur

- `templates/boarding-pass/` — markup, gaya, skrip, dan aset tema.
- `events/<slug>/` — `wedding.js` (data satu pernikahan) + `assets/` (foto, musik).
- `build.mjs <slug>` — menggabungkan tema + satu event ke `dist/`.
- `apps-script.gs` — backend RSVP & ucapan di Google Sheets.
- `docs/` — audit codebase dan spec aset grafis.

## Integrasi Buku Tamu Lembar Kabar

Dengan blok `guestbook`, ucapan dan RSVP tersimpan di buku tamu acara (Supabase), sehingga semua tamu melihat daftar yang sama, mempelai bisa memoderasi dan mengekspornya, dan tamu yang datang bisa check-in di kiosk dengan QR. Blok ini ditaruh di `events/<slug>/wedding.js` dan dipakai bila `demo: false`; ia menggantikan `rsvpEndpoint`. Bila kosong, perilaku lama (penyimpanan lokal atau Google Apps Script) tidak berubah.

```js
guestbook: { url: "https://PROYEK.supabase.co", anonKey: "ANON_KEY", slug: "ayu-raka", appUrl: "https://bukutamu.lembarkabar.web.id" }
```

Salin nilainya dari dasbor buku tamu, **Pengaturan > Integrasi undangan**. Acara perlu fitur `embed` (dan `rsvp` untuk konfirmasi kehadiran). `anonKey` adalah kunci publik Supabase yang memang boleh tampil di halaman. `slug` bawaannya `id` di `wedding.js`. Isi `appUrl` agar QR memuat tautan `/<slug>/u/<kode>`.

- **Tautan personal**: bila `?to=` berbentuk kode tamu (6 atau 8 karakter; tab *QR undangan* di dasbor), sampul menyapa tamu dengan namanya, nama terisi otomatis, jumlah tamu dibatasi jatahnya, ucapan ditautkan ke kodenya, dan muncul kartu **Kode check-in** berisi QR untuk meja penerima tamu (hanya bila paket acara menyertakan QR). Kode tak dikenal dan nama biasa disapa seperti biasa.
- Di mode ini ucapan wajib diisi, pilihan "Masih Ragu" disembunyikan (buku tamu hanya mengenal hadir atau tidak hadir; rekap manifest ikut menampilkan dua kolom), dan daftar ucapan menyegarkan diri tiap 30 detik. Bila acara belum mulai, sudah selesai, diarsipkan, atau fiturnya mati, formulir diganti kalimat singkat.
- Halaman harus dibuka lewat `http(s)` (bukan `file://`). Berkas di `vendor/` (`guestbook-client.js`, `qrcode.mjs`) adalah salinan tanpa perubahan yang disalin `build.mjs` ke `dist/`; jangan diedit. Daftar ucapan menampilkan 50 terbaru.

## Undangan baru

1. Salin `events/ayu-raka/` ke slug baru, ubah `wedding.js`, ganti isi `assets/`. Data contoh fiktif.
2. Set `demo: false`. Pasang `apps-script.gs` (langkah di kepala file) dan isi `rsvpEndpoint`. Tanpa endpoint dan bukan demo, form konfirmasi disembunyikan.
3. `node build.mjs <slug>`, deploy isi `dist/`. Vercel: ubah `buildCommand` di `vercel.json`.

### Preview WhatsApp

Crawler WhatsApp tidak menjalankan JavaScript, jadi `build.mjs` menulis judul, deskripsi, dan meta `og:*` langsung ke HTML.

- Isi `siteUrl` dengan alamat undangan yang sudah online (`https://…/`). Tanpa itu `og:image` tidak bisa absolut dan WhatsApp tidak menampilkan gambar; build memberi peringatan.
- Buat `events/<slug>/og.jpg` (1200×630) dari `templates/boarding-pass/assets/og-background.jpg` dengan nama pasangan & tanggal di area kanan. Tanpa file ini dipakai latar polos tanpa nama.

Field tambahan dibanding skema olive/betawi (semua opsional kecuali `role`):

| Field | Fungsi |
|---|---|
| `couple[].role` | `'groom'` → CAPTAIN, `'bride'` → CO-PILOT. Tanpa field ini, `couple[0]` dianggap mempelai wanita (konvensi olive). |
| `initials` | Untuk `{inisial} AIRLINES` dan nomor flight. Kosong → huruf pertama tiap nama di `names`. |
| `route {from, to}` | Rute di tiket. Default `Sendiri → Bersama`. |
| `showCouplePhotos` | `false` → kartu kru memakai inisial. |
| `dressCode {note, colors[]}` | Disembunyikan bila tidak ada. Warna boleh `'#hex'` atau `{ color: '#hex', name: 'Krem' }`; nama tampil di bawah palet dan dibacakan screen reader. |
| `story[].city` | Nama transit di rute cerita. |
| `rsvpEndpoint` | URL Web app Apps Script (`…/exec`). |
| `siteUrl` | Alamat undangan online, untuk preview WhatsApp. |

Repo ini publik. Jangan simpan daftar tamu, data RSVP, atau data pribadi lain di sini.

## Live wish screen (`C:/Program Files/Git/layar/`)

A projector screen for the wedding day, themed Boarding Pass (airline ticket, departure-board counters, tear-off wish passes). The engine is shared from the Lembar Kabar guestbook (`vendor/guestbook-layar.js`); the look lives in `layar/`.

- Address: `C:/Program Files/Git/layar/`. It reads the same `guestbook` block as the invitation (the event's `wedding.js`). The event needs the **Layar ucapan** (`layar`) feature on.
- Two views: `spotlight` (one large wish, default) and `wall` (a 3x3 wall of the latest wishes). Use `?mode=wall` or `?wall`. Keys: `F` full screen, `M` switch view, `Space` next wish.
- Preview without a server: `C:/Program Files/Git/layar/?demo` plays a sample feed. Without a `guestbook` block the screen also runs in demo mode. `?poll=` and `?dwell=` take milliseconds.
- Hook it up in the guestbook admin: **Pengaturan > Alamat layar ucapan bertema**, enter `https://YOUR-INVITATION-DOMAINC:/Program Files/Git/layar/`. The "Layar ucapan" button on the Ringkasan tab then opens this screen.
- `vendor/guestbook-layar.js` (and `.d.ts`) is a byte-for-byte copy of `public/embed/` in the `lembar-digital-guestbook` repository (commit `f42b24a`); do not edit it, overwrite it when the engine is updated.
