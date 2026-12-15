import * as THREE from 'three'



/* =====================================================================
   HAMSTER TYCOON 3D LAB
   React + Vite + Tailwind + three / @react-three/fiber / @react-three/drei
   ===================================================================== */

/* ---------------------------- Util ---------------------------------- */
const rnd = (a, b) => a + Math.random() * (b - a)
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const angDiff = (t, y) => ((t - y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
const GY = 0.03 // tinggi telapak kaki di atas lantai serbuk kayu
const STUCK_SAMPLE = 0.6 // detik: selang pencatatan posisi untuk deteksi anti-stuck hamster

// Jam permainan untuk umur & jeda kawin. Untuk menguji tahap umur tanpa menunggu berjam-jam,
// buka halaman dengan ?agespeed=600 (1 detik nyata = 10 menit umur). Default 1 = waktu nyata.
const CLOCK = {
  base: Date.now(), real: Date.now(), // titik acuan: waktu permainan `base` bertepatan dengan waktu nyata `real`
  speed: (() => {
    if (!import.meta.env.DEV) return 1 // ?agespeed hanya untuk `npm run dev`: di build produksi bisa dipakai curang & merusak umur/jeda kawin di save
    try {
      const v = parseFloat(new URLSearchParams(window.location.search).get('agespeed'))
      return Number.isFinite(v) && v >= 1 ? Math.min(v, 3600) : 1
    } catch (e) { return 1 }
  })(),
}
const gameNow = () => CLOCK.base + (Date.now() - CLOCK.real) * CLOCK.speed
// Ganti kecepatan tanpa melompat: waktu permainan saat ini dijadikan titik acuan baru (dipakai Panel Developer)
const setClockSpeed = (sp) => { CLOCK.base = gameNow(); CLOCK.real = Date.now(); CLOCK.speed = sp }

export { rnd, V, angDiff, GY, STUCK_SAMPLE, CLOCK, gameNow, setClockSpeed }
