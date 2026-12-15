/* =====================================================================
   INTERAKSI, IKATAN (BOND) & PENDAPATAN OFFLINE — murni logika, tanpa React.
   ===================================================================== */
import { RARITY } from './gameplay'
import { SPECIES_BY_CODE, stageFromBornAt } from './species50'

/* ------------------------------ Ikatan -------------------------------- */
// Poin ikatan minimum untuk Lv. 1..5
export const BOND_LEVELS = [0, 20, 60, 120, 200]
export const BOND_MAX = BOND_LEVELS.length
export const BOND_PERKS = [
  '',
  'Lompat senang & hati 💕 saat dielus',
  'Aksesori pita 🎀 di atas kepala',
  '+10% koin dari wahana & kuaci',
  'Mahkota 👑 & +15% koin',
]
export const bondLevel = (h) => {
  const p = Math.max(0, Number(h && h.bond) || 0)
  let lv = 1
  for (let i = 0; i < BOND_LEVELS.length; i++) if (p >= BOND_LEVELS[i]) lv = i + 1
  return lv
}
export const bondProgress = (h) => {
  const lv = bondLevel(h), p = Math.max(0, Number(h.bond) || 0)
  if (lv >= BOND_MAX) return { lv, pct: 100, next: null, need: 0 }
  const lo = BOND_LEVELS[lv - 1], hi = BOND_LEVELS[lv]
  return { lv, pct: Math.round(((p - lo) / (hi - lo)) * 100), next: BOND_PERKS[lv], need: hi - p }
}
// Aksesori yang tampil di label 3D & foto (berdasarkan level ikatan)
export const bondAccessory = (h) => { const lv = bondLevel(h); return lv >= 5 ? '👑' : lv >= 3 ? '🎀' : '' }
// Pengali koin dari ikatan (dipakai di <Hamster> untuk semua koin wahana & kuaci)
export const bondCoinMult = (h) => { const lv = bondLevel(h); return lv >= 5 ? 1.15 : lv >= 4 ? 1.1 : 1 }

/* ------------------------- Elus / camilan / main ------------------------ */
export const PET_CD_MS = 20000        // jeda elus per hamster
export const PET_BOND = 1
export const PET_HAPPY = 4
export const TREAT_COST = 15          // koin per camilan
export const TREAT_CD_MS = 60000      // jeda camilan per hamster
export const TREAT_BOND = 3
export const TREAT_HUNGER = 12
export const TREAT_HAPPY = 10
export const PLAY_CD_MS = 5 * 60000   // jeda mini-game Tangkap Kuaci per hamster
export const PLAY_SECS = 20           // lama satu ronde mini-game
export const PLAY_BOND = 5
export const PLAY_HAPPY = 15
export const PLAY_COIN_PER_SEED = 1.5 // koin per kuaci tertangkap, kuaci emas = ×3
export const PLAY_COIN_CAP = 400       // batas koin satu ronde mini-game

export const cdLeft = (h, key, cd, now = Date.now()) => Math.min(cd, Math.max(0, (Number(h[key]) || 0) + cd - now)) // jam mundur tidak membuat jeda macet
export const petEffect = (h, now = Date.now()) => ({ bond: (h.bond || 0) + PET_BOND, happiness: Math.min(100, h.happiness + PET_HAPPY), petAt: now })
export const treatEffect = (h, now = Date.now()) => ({
  bond: (h.bond || 0) + TREAT_BOND, hunger: Math.min(100, h.hunger + TREAT_HUNGER), happiness: Math.min(100, h.happiness + TREAT_HAPPY), treatAt: now,
})
export const playEffect = (h, now = Date.now()) => ({ bond: (h.bond || 0) + PLAY_BOND, happiness: Math.min(100, h.happiness + PLAY_HAPPY), playAt: now })
// Rate hamster hanya menambah sedikit (1 + 25% rate), supaya mini-game tidak menjadi sumber koin utama
export const playCoins = (h, score) => Math.min(PLAY_COIN_CAP, Math.round(Math.max(0, score) * PLAY_COIN_PER_SEED * (1 + 0.25 * Math.min(25, h.rate || 1)) * bondCoinMult(h)))

/* --------------------------- Pendapatan offline --------------------------- */
export const OFFLINE_MAX_MS = 8 * 3600000 // maksimal 8 jam dihitung
export const OFFLINE_MIN_MS = 5 * 60000   // di bawah 5 menit tidak ada popup
export const OFFLINE_RATE = 0.4           // koin per menit per (rate hamster × pengali level wahana) — jauh di bawah pendapatan saat main
export const OFFLINE_WORKERS = 10         // hanya 10 hamster terbaik yang ikut menghasilkan saat offline
export const OFFLINE_CAP_MIN = 1500       // batas koin offline paling kecil
export const OFFLINE_CAP_PER_RATE = 150   // batas naik sesuai kekuatan (jumlah rate hamster yang bekerja)
export const OFFLINE_CAP_MAX = 30000      // batas mutlak koin offline sekali kembali
// Batas koin untuk satu kali kembali, menyesuaikan progres pemain
export const offlineCap = (rateSum) => Math.min(OFFLINE_CAP_MAX, Math.round(OFFLINE_CAP_MIN + OFFLINE_CAP_PER_RATE * Math.max(0, rateSum || 0)))
// Hamster yang ikut menghasilkan: bukan bayi dan tidak sakit
export function offlineEarnings(hamsters, levels, gapMs, now = Date.now()) {
  const ms = Math.min(OFFLINE_MAX_MS, Math.max(0, gapMs || 0))
  if (ms < OFFLINE_MIN_MS) return null
  const lv = levels || {}
  const LM = [1, 1.6, 2.3, 3.1, 4], m = (x) => LM[Math.min(5, Math.max(1, Math.floor(x) || 1)) - 1] // sama dengan LEVEL_MULT di game/economy.js
  const avgLv = (m(lv.wheel) + m(lv.slide) + m(lv.tunnel)) / 3
  const rates = []
  for (const h of hamsters || []) {
    if (!h || h.isSick || stageFromBornAt(h.bornAt, now) === 'baby') continue
    const tier = SPECIES_BY_CODE[h.code] ? SPECIES_BY_CODE[h.code].tier : 0
    const r = Math.min(RARITY[3].rate, Math.max(0, Number(h.rate) || RARITY[tier].rate)) // rate rusak/terlalu besar dibatasi
    rates.push({ r, k: r * bondCoinMult(h) })
  }
  rates.sort((x, y) => y.k - x.k)
  const best = rates.slice(0, OFFLINE_WORKERS)
  const perMin = best.reduce((t, x) => t + x.k, 0) * avgLv * OFFLINE_RATE
  const max = offlineCap(best.reduce((t, x) => t + x.r, 0))
  const raw = Math.floor(perMin * (ms / 60000))
  const coins = Math.min(raw, max)
  if (!(coins >= 1)) return null
  return { coins, ms, max, capped: gapMs > OFFLINE_MAX_MS || raw > max, workers: best.length }
}
// Gabungkan beberapa kali kembali dalam satu sesi tanpa melewati batas
export const mergeOffline = (a, b) => {
  if (!a) return b
  if (!b) return a
  const max = Math.max(a.max || 0, b.max || 0)
  const coins = Math.min(max, a.coins + b.coins)
  return { ...b, coins, max, ms: Math.min(OFFLINE_MAX_MS, a.ms + b.ms), capped: a.capped || b.capped || a.coins + b.coins > max }
}
