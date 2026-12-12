// Keep the credit attached to the music control without changing its gesture.
window.showMusicCredit = function (control, source) {
  if (!control || !source.endsWith('goldberg.mp3') || document.getElementById('music-credit')) return
  const info = document.createElement('button')
  info.id = 'music-credit'
  info.type = 'button'
  info.textContent = 'ⓘ'
  info.setAttribute('aria-label', 'Kredit musik — Kimiko Ishizaka')
  info.setAttribute('aria-haspopup', 'dialog')
  info.style.cssText = 'position:fixed;z-index:9999;width:26px;height:26px;border:1px solid #0002;border-radius:50%;padding:0;font:18px/1 sans-serif;color:#342820;background:#fffefaed;cursor:pointer'
  const dialog = document.createElement('dialog')
  dialog.style.cssText = 'margin:auto;padding:24px;max-width:min(340px,86vw);border:0;border-radius:16px;color:#342820;background:#fffefa;font:16px/1.55 system-ui'
  dialog.setAttribute('aria-label', 'Kredit musik')
  dialog.innerHTML = '<strong>Goldberg Variations, BWV 988 - Variatio 8</strong><p>J. S. Bach · Piano oleh Kimiko Ishizaka</p><p><a style="text-decoration:underline" href="https://opengoldbergvariations.org/" target="_blank" rel="noopener">Open Goldberg</a> · <a style="text-decoration:underline" href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0 1.0</a></p><p>Rekaman utuh, dikonversi ke MP3 128 kbps dengan volume naik perlahan di awal. Diputar berulang.</p><button type="button" style="padding:8px;text-decoration:underline;cursor:pointer">Tutup</button>'
  dialog.querySelector('button').onclick = () => dialog.close()
  info.onclick = () => dialog.showModal()
  document.body.append(info, dialog)
  function position() {
    const rect = control.getBoundingClientRect()
    info.hidden = !rect.width || !rect.height || getComputedStyle(control).visibility === 'hidden'
    info.style.left = (rect.left > innerWidth / 2 ? rect.left - 30 : rect.right + 4) + 'px'
    info.style.top = Math.max(2, rect.top + rect.height / 2 - 13) + 'px'
  }
  new ResizeObserver(position).observe(control)
  window.addEventListener('resize', position)
  window.addEventListener('scroll', position, { passive: true })
  position()
}
