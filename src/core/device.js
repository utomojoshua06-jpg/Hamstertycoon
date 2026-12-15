import { useEffect, useState } from 'react'

/* --------------- Landscape HP: deteksi, kunci, layar penuh ------------- */
// "HP" = layar sentuh / jendela sempit DAN sisi pendek layar fisik < 700px (tablet & desktop tidak ikut dipaksa landscape)
const isPhoneLike = () => {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : 'ontouchstart' in window
  const shortScreen = window.screen ? Math.min(window.screen.width, window.screen.height) : Math.min(window.innerWidth, window.innerHeight)
  const narrow = Math.min(window.innerWidth, window.innerHeight) < 600
  return (coarse || narrow) && shortScreen < 700
}
const isPortraitPhone = () => isPhoneLike() && window.innerHeight > window.innerWidth
// Mode grafis ringan (HP & tablet sentuh, atau perangkat ber-RAM kecil): bayangan lebih kecil, tanpa ContactShadows,
// resolusi render maks 1,5x, dan label nama hanya untuk hamster terpilih. Tambahkan ?hq=1 di URL untuk memaksa kualitas penuh.
const LOW_GFX = (() => {
  try {
    const q = new URLSearchParams(window.location.search)
    if (q.get('hq') === '1') return false
    if (q.get('lq') === '1') return true
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches
    const lowMem = typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 4
    return !!(isPhoneLike() || coarse || lowMem)
  } catch (e) { return false }
})()
// Layar penuh (hanya jika diminta) lalu kunci orientasi landscape. Keduanya butuh gestur pengguna dan
// tidak didukung semua browser (mis. iPhone Safari), jadi semua dibungkus try/catch dan gagal dengan tenang.
async function lockLandscape(fullscreen = false) {
  try {
    const el = document.documentElement
    if (fullscreen && !document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' })
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    }
  } catch (e) { /* layar penuh ditolak */ }
  try { await window.screen?.orientation?.lock?.('landscape') } catch (e) { /* kunci orientasi tidak didukung */ }
}
function useNeedLandscape() {
  const [v, setV] = useState(isPortraitPhone)
  useEffect(() => {
    const f = () => setV(isPortraitPhone())
    window.addEventListener('resize', f)
    window.addEventListener('orientationchange', f)
    const so = window.screen && window.screen.orientation
    if (so && so.addEventListener) so.addEventListener('change', f)
    f()
    return () => {
      window.removeEventListener('resize', f)
      window.removeEventListener('orientationchange', f)
      if (so && so.removeEventListener) so.removeEventListener('change', f)
    }
  }, [])
  return v
}

export { isPhoneLike, isPortraitPhone, LOW_GFX, lockLandscape, useNeedLandscape }
