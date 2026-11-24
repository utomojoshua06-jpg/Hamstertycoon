/* =====================================================================
   LOGIKA GAMEPLAY (diport dari proyek 2.5D "Hamster Tycoon: 50 Species Genetics Lab")
   File ini murni logika (tanpa React/three) supaya mudah diuji dan disetel.
   Angka-angka di sini sengaja dibuat konstanta di atas agar mudah diubah.
   ===================================================================== */
import { SPECIES50, SPECIES_BY_CODE, STAGE_MS, stageFromBornAt } from './species50.js'

/* ------------------------------ Konstanta ---------------------------- */
export const TICK_MS = 6000          // detak simulasi (sama dengan proyek lama: lapar/kotor/sakit tiap 6 detik)
export const MAX_HAMSTERS = 8        // kapasitas hamster di kandang pertama
export const CAGE_MAX = 4            // jumlah kandang maksimal di atas satu meja (grid 2x2)
export const CAGE_CAP_BONUS = 6      // tambahan kapasitas hamster per kandang baru
export const CAGE_PRICES = [0, 1200, 3500, 9000] // harga membuka kandang ke-N (indeks 0 = kandang awal, gratis)
export const BRIDGE_PRICES = [400, 800, 1500, 2500] // harga terowongan penghubung, urutan: 1↔2, 1↔3, 2↔4, 3↔4
export const SPRINKLE_COST = 3       // biaya sebar kuaci per kandang yang ditebari
export const RIDE_HUNGER_COST = 2    // lapar bertambah tiap selesai main roda/perosotan/terowongan
export const RIDE_HYGIENE_COST = 1.5 // bulu makin kotor tiap selesai main wahana
export const SENIOR_GRACE_MS = 6 * 3600000 // lama hidup setelah fase Senior dimulai sebelum faktor usia tua mulai menggerogoti kesehatan
export const OLD_AGE_DECAY = 0.35    // penurunan health per detak (6 dtk) karena usia tua: 100 → 0 dalam ± 29 menit
export const BREEDS_MAX = 3          // jatah kawin per hamster (setelah itu pensiun)
export const BREED_CD_MS = 3600000   // jeda kawin 1 jam
export const SEED_HUNGER = 18        // kenyang per kuaci
export const SEED_HAPPY = 8          // senang per kuaci
export const BRUSH_COST = 10         // biaya sikat
export const BRUSH_GAIN = 35         // hygiene per sikat
export const MED_COST = 85           // biaya obat
export const NAMES = ['Mochi', 'Koko', 'Bubu', 'Nori', 'Pudding', 'Cookie', 'Momo', 'Latte', 'Tofu', 'Boba', 'Kiki', 'Nana', 'Gizmo', 'Ciko', 'Pipo', 'Dodo']

// Ekonomi per tier. rate = pengali koin (sama dengan `rate` di katalog lama), sell/fee dari proyek 2.5D.
export const RARITY = [
  { name: 'Common',    color: '#9CA3AF', price: 100,  rate: 1, sell: 20,   fee: 80 },
  { name: 'Uncommon',  color: '#3FB07F', price: 250,  rate: 2, sell: 65,   fee: 200 },
  { name: 'Rare',      color: '#E0709A', price: 600,  rate: 3, sell: 220,  fee: 500 },
  { name: 'Epic',      color: '#D9A200', price: 1500, rate: 5, sell: 750,  fee: 1200 },
  { name: 'Legendary', color: '#7C4DDB', price: 4000, rate: 8, sell: 3000, fee: 3000 },
]

export const BREED_LABEL = { robo: 'Roborovski', dwarf: 'Dwarf', chinese: 'Chinese', syrian: 'Syrian', giant: 'Giant' }
export const BREED_VOICE = { robo: 1.4, dwarf: 1.2, chinese: 1.1, syrian: 1.0, giant: 0.85 } // nada cicit

export const TR = ['foodie', 'sleepy', 'hyper', 'neat', 'fierce']
export const TRAIT_INFO = {
  foodie: { ic: '🍖', n: 'Rakus',   d: 'Cepat lapar, tapi paling kencang mengejar kuaci' },
  sleepy: { ic: '💤', n: 'Pemalas', d: 'Hemat tenaga, kotor lebih lambat, sering tidur' },
  hyper:  { ic: '⚡', n: 'Lincah',  d: 'Bergerak lebih cepat' },
  neat:   { ic: '✨', n: 'Resik',   d: 'Bulu tetap bersih lebih lama' },
  fierce: { ic: '😠', n: 'Galak',   d: 'Bonus peluang naik tier saat breeding' },
}
export const STAGE_INFO = {
  baby:     { ic: '🍼', n: 'Bayi' },
  juvenile: { ic: '🌱', n: 'Remaja' },
  adult:    { ic: '🐹', n: 'Dewasa' },
  senior:   { ic: '🧓', n: 'Senior' },
}

/* ------------------------------ Util --------------------------------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const num = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d)
// Kapasitas total hamster untuk `cages` kandang terbuka
export const capacityFor = (cages) => MAX_HAMSTERS + CAGE_CAP_BONUS * (clamp(Math.floor(cages) || 1, 1, CAGE_MAX) - 1)
export const tierOf = (h) => (SPECIES_BY_CODE[h.code] ? SPECIES_BY_CODE[h.code].tier : 0)
export const pickTrait = (rng = Math.random) => TR[Math.floor(rng() * TR.length)]
export const pickName = (rng = Math.random) => NAMES[Math.floor(rng() * NAMES.length)]

export function fmtDur(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000))
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  return d > 0 ? `${d}h ${h}j` : h > 0 ? `${h}j ${m % 60}m` : `${m}m`
}

/* --------------------------- Buat hamster ---------------------------- */
// `bornAt` default: Dewasa (supaya hamster awal langsung bisa bekerja)
export function makeHamster(o, now = Date.now()) {
  const sp = SPECIES_BY_CODE[o.code]
  return {
    id: o.id,
    name: o.name,
    code: o.code,
    generation: o.generation || 1,
    trait: TR.includes(o.trait) ? o.trait : pickTrait(o.rng),
    bornAt: Number.isFinite(o.bornAt) ? o.bornAt : now - STAGE_MS.adult - 3600000,
    hunger: o.hunger ?? 80,
    happiness: o.happiness ?? 60,
    hygiene: 100,
    health: 100,
    isSick: false,
    breedsLeft: BREEDS_MAX,
    cdUntil: 0,
    parentIds: o.parentIds || [null, null],
    parentNames: o.parentNames || [],
    rate: o.rate ?? RARITY[sp.tier].rate,
    voice: o.voice ?? BREED_VOICE[sp.breed],
    cageIndex: Math.floor(num(o.cageIndex, 0, CAGE_MAX - 1, 0)), // kandang tempat hamster berada (0-3)
  }
}

// Hanya field ini yang disimpan ke localStorage (start/yaw/stage adalah data runtime)
export const serializeHamster = (h) => ({
  id: h.id, name: h.name, code: h.code, generation: h.generation, trait: h.trait, bornAt: h.bornAt,
  hunger: h.hunger, happiness: h.happiness, hygiene: h.hygiene, health: h.health, isSick: !!h.isSick,
  breedsLeft: h.breedsLeft, cdUntil: h.cdUntil, parentIds: h.parentIds, parentNames: h.parentNames,
  rate: h.rate, voice: h.voice, cageIndex: Math.floor(num(h.cageIndex, 0, CAGE_MAX - 1, 0)),
})

// Validasi data dari localStorage. Mengembalikan null jika spesiesnya tidak dikenal.
export function normalizeHamster(r, now = Date.now()) {
  if (!r || typeof r !== 'object' || !SPECIES_BY_CODE[r.code] || typeof r.id !== 'string' || !r.id) return null
  const base = makeHamster({ id: r.id, name: typeof r.name === 'string' && r.name ? r.name.slice(0, 24) : pickName(), code: r.code, trait: r.trait }, now)
  const ids = Array.isArray(r.parentIds) ? r.parentIds.slice(0, 2).map((x) => (typeof x === 'string' ? x : null)) : [null, null]
  while (ids.length < 2) ids.push(null)
  return {
    ...base,
    generation: Math.floor(num(r.generation, 1, 999, 1)),
    bornAt: Number.isFinite(r.bornAt) ? r.bornAt : base.bornAt,
    hunger: num(r.hunger, 0, 100, 80),
    happiness: num(r.happiness, 0, 100, 60),
    hygiene: num(r.hygiene, 0, 100, 100),
    health: num(r.health, 0, 100, 100),
    isSick: !!r.isSick,
    breedsLeft: Math.floor(num(r.breedsLeft, 0, BREEDS_MAX, BREEDS_MAX)),
    cdUntil: num(r.cdUntil, 0, Infinity, 0),
    parentIds: ids,
    parentNames: Array.isArray(r.parentNames) ? r.parentNames.filter((x) => typeof x === 'string').slice(0, 2) : [],
    rate: num(r.rate, 0.1, 100, base.rate),
    voice: num(r.voice, 0.5, 2, base.voice),
    cageIndex: Math.floor(num(r.cageIndex, 0, CAGE_MAX - 1, 0)),
  }
}

/* ------------------------- Usia tua & kematian ----------------------- */
// Usia tua: melewati awal fase Senior + SENIOR_GRACE_MS. Setelah itu health turun terus (tanpa bisa pulih)
export const isOldAge = (h, now = Date.now()) => now - h.bornAt >= STAGE_MS.senior + SENIOR_GRACE_MS
export const isDead = (h) => h.health <= 0
// Penyebab kematian untuk pesan duka cita
export function deathCause(h, now = Date.now()) {
  if (isOldAge(h, now)) return 'usia tua'
  if (h.hunger <= 0) return 'kelaparan'
  if (h.isSick) return 'sakit yang tidak diobati'
  if (h.hygiene < 25) return 'kandang kotor yang terlantar'
  return 'terlantar'
}
// Kelelahan setelah bermain wahana: lebih cepat lapar & kotor
export const applyRideWear = (h) => ({
  hunger: Math.max(0, h.hunger - RIDE_HUNGER_COST),
  hygiene: Math.max(0, h.hygiene - RIDE_HYGIENE_COST),
})

/* ------------------------- Simulasi per detak ------------------------ */
// Port dari interval 6 detik proyek 2.5D: lapar, kotor, risiko sakit, kesehatan.
// ageStep: berapa ms umur yang "dibekukan" saat sakit (penuaan dijeda selama sakit, seperti proyek lama).
export function tickHamster(h, rng = Math.random, ageStep = TICK_MS, now = Date.now()) {
  const tr = h.trait
  const hunger = Math.max(0, h.hunger - (tr === 'foodie' ? 1.5 : tr === 'sleepy' ? 0.5 : 1))
  const hygiene = Math.max(0, h.hygiene - 0.5 * (tr === 'sleepy' ? 0.5 : tr === 'neat' ? 0.3 : 1))
  let sick = !!h.isSick
  if (!sick && (hygiene < 25 || hunger < 20) && rng() < 0.12) sick = true
  // health <= 0 => hamster meninggal (ditangani <App>: dihapus dari daftar + toast duka cita)
  let health = sick || hunger === 0
    ? Math.max(0, h.health - 100 / 300)
    : hunger > 70 && hygiene > 70 ? Math.min(100, h.health + 2)
    : hunger >= 50 ? Math.min(100, h.health + 0.5)
    : h.health
  // Usia tua: kesehatan terus menurun dan tidak bisa pulih, hingga wafat
  if (isOldAge(h, now)) health = Math.max(0, Math.min(health, h.health) - OLD_AGE_DECAY)
  const bad = sick || hunger < 30 || hygiene < 30
  const happiness = bad ? Math.max(0, h.happiness - 1) : h.happiness > 30 ? h.happiness - 0.2 : h.happiness
  return { ...h, hunger, hygiene, health, happiness, isSick: sick, bornAt: sick ? h.bornAt + ageStep : h.bornAt }
}

// Efek memakan 1 kuaci
export const eatEffect = (h) => ({
  hunger: Math.min(100, h.hunger + SEED_HUNGER),
  happiness: Math.min(100, h.happiness + SEED_HAPPY),
})

/* ------------------------ Efek ke gerak 3D --------------------------- */
// Pengali kecepatan jalan umum (sifat, sakit, lemah, senior)
export function speedMul(h) {
  let m = 1
  if (h.trait === 'hyper') m *= 1.15
  if (h.trait === 'sleepy') m *= 0.85
  if (h.isSick) m *= 0.5
  else if (h.health < 30) m *= 0.7
  if (h.stage === 'senior') m *= 0.9
  return m
}
// Pengali kecepatan saat mengejar kuaci: makin lapar makin kencang, Rakus punya bonus tetap
export function chaseBoost(h) {
  if (!h) return 1
  let b = 1
  if (h.hunger < 40) b += 0.3 + ((40 - h.hunger) / 40) * 0.3
  if (h.trait === 'foodie') b += 0.25
  return clamp(b, 1, 1.9)
}

/* ------------------------------ Umur --------------------------------- */
export function stageProgress(h, now) {
  const age = Math.max(0, now - h.bornAt)
  const stage = stageFromBornAt(h.bornAt, now)
  const marks = [0, STAGE_MS.juvenile, STAGE_MS.adult, STAGE_MS.senior]
  const i = ['baby', 'juvenile', 'adult', 'senior'].indexOf(stage)
  if (i === 3) return { stage, next: null, remain: 0, pct: 100, age }
  const lo = marks[i], hi = marks[i + 1]
  return { stage, next: ['juvenile', 'adult', 'senior'][i], remain: hi - age, pct: clamp(((age - lo) / (hi - lo)) * 100, 0, 100), age }
}

/* ----------------------------- Breeding ------------------------------ */
export const breedFee = (A, B) => RARITY[Math.max(tierOf(A), tierOf(B))].fee

export function isBreedReady(h, now) {
  return stageFromBornAt(h.bornAt, now) === 'adult' && h.hunger >= 50 && h.hygiene >= 40 && !h.isSick && h.breedsLeft > 0 && (h.cdUntil || 0) <= now
}

export function isInbred(A, B) {
  const pa = A.parentIds || [], pb = B.parentIds || []
  return pa.includes(B.id) || pb.includes(A.id) || pa.some((x) => x && pb.includes(x))
}

// Mengembalikan alasan tidak bisa kawin (string), atau '' jika boleh.
// `max`: kapasitas total hamster (naik saat kandang diekspansi)
export function breedBlock(A, B, { now, coins, count, max = MAX_HAMSTERS }) {
  if (!A || !B || A.id === B.id) return 'Pilih dua hamster yang berbeda'
  for (const h of [A, B]) {
    const st = stageFromBornAt(h.bornAt, now)
    if (st === 'baby' || st === 'juvenile') return `${h.name} belum dewasa`
    if (st === 'senior') return `${h.name} sudah senior (pensiun)`
    if (h.breedsLeft < 1) return `${h.name} sudah pensiun (jatah kawin habis)`
    if (h.isSick) return `${h.name} sedang sakit`
    if ((h.cdUntil || 0) > now) return `${h.name} masih istirahat ${fmtDur(h.cdUntil - now)}`
    if (h.hunger < 50) return `${h.name} terlalu lapar (min 50)`
    if (h.hygiene < 40) return `${h.name} terlalu kotor (min 40)`
  }
  if (count >= max) return `Kandang penuh (${max}/${max})`
  const fee = breedFee(A, B)
  if (coins < fee) return `Koin kurang (butuh ${fee})`
  return ''
}

// Tabel peluang dasar tier anak menurut rata-rata tier induk (dari proyek 2.5D)
const TBL = [[82, 17, 1, 0, 0], [48, 44, 7.5, 0.5, 0], [10, 35, 47, 7.5, 0.5], [0, 15, 45, 35, 5]]

// Genetika: tier anak lalu spesies acak di tier itu (spesies yang belum pernah ditemukan 2x lebih mungkin).
// Legendary hanya bisa lahir jika salah satu induk Epic/Legendary. Inbreeding memangkas peluang naik tier.
export function rollOffspring(A, B, rng = Math.random, seen = []) {
  const tA = tierOf(A), tB = tierOf(B)
  const p = TBL[Math.min(3, Math.floor((tA + tB) / 2))].slice()
  const inb = isInbred(A, B)
  const df = A.hygiene < 60 || B.hygiene < 60 ? 0.9 : 1
  const rt = Math.max(tA, tB)
  const mb = (((A.trait === 'foodie' && A.hunger >= 90) || (B.trait === 'foodie' && B.hunger >= 90)) ? 5 : 0)
    + ((A.trait === 'fierce' || B.trait === 'fierce') ? 6 : 0)
  p[4] = 0
  for (let i = 0; i < 5; i++) {
    const cp = i === rt + 1 ? (10 + mb) * (inb ? 0.5 : 1) * df : i > rt + 1 ? 0 : 100
    if (p[i] > cp) { p[Math.min(rt, 3)] += p[i] - cp; p[i] = cp }
  }
  let r = rng() * p.reduce((a, b) => a + b, 0), t = 0
  for (let i = 0; i < 5; i++) { r -= p[i]; if (r < 0) { t = i; break } t = i }
  if (t > 3) t = 3
  if (rt >= 3 && rng() * 100 < (inb ? 1 : 4 + mb) * df) t = 4
  const pool = SPECIES50.filter((s) => s.tier === t).map((s) => ({ s, w: seen.includes(s.code) ? 1 : 2 }))
  const tot = pool.reduce((a, x) => a + x.w, 0)
  let q = rng() * tot, pick = pool[0].s
  for (const x of pool) { q -= x.w; if (q < 0) { pick = x.s; break } }
  return { code: pick.code, tier: t, isNew: !seen.includes(pick.code), inbred: inb }
}

/* --------------------------- Jual / status --------------------------- */
const SELL_STAGE = { baby: 0.5, juvenile: 0.75, adult: 1, senior: 0.7 }
export const sellValue = (h, now) => Math.round(RARITY[tierOf(h)].sell * SELL_STAGE[stageFromBornAt(h.bornAt, now)])

// Ikon status di atas kepala hamster 3D
export function statusIcons(h, { sleeping = false, now = Date.now() } = {}) {
  let s = ''
  if (h.isSick) s += '🤢'
  if (h.hygiene < 45) s += '💩'
  if (h.hunger < 30) s += '🍽️'
  if (h.happiness < 25 && !h.isSick) s += '😢'
  if (sleeping) s += '💤'
  if (isBreedReady(h, now)) s += '❤️'
  return s
}
