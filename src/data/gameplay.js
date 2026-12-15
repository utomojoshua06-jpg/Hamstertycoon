/* =====================================================================
   LOGIKA GAMEPLAY (diport dari proyek 2.5D "Hamster Tycoon: 50 Species Genetics Lab")
   File ini murni logika (tanpa React/three) supaya mudah diuji dan disetel.
   Angka-angka di sini sengaja dibuat konstanta di atas agar mudah diubah.
   ===================================================================== */
import { SPECIES_BY_CODE, SPECIES_DEFS, STAGE_MS, LEGENDARY_TIER, stageFromBornAt, migrateCode, randomVariant } from './species50.js'

/* ------------------------------ Konstanta ---------------------------- */
export const TICK_MS = 6000          // detak simulasi (sama dengan proyek lama: lapar/kotor/sakit tiap 6 detik)
export const MAX_HAMSTERS = 25        // kapasitas hamster di kandang pertama
export const CAGE_MAX = 4            // jumlah kandang maksimal di atas satu meja (grid 2x2)
export const CAGE_CAP_BONUS = 25      // tambahan kapasitas hamster per kandang baru
export const CAGE_PRICES = [0, 1500, 5000, 15000] // harga membuka kandang ke-N (indeks 0 = kandang awal, gratis)
export const BRIDGE_PRICES = [500, 1000, 2000, 3500] // harga terowongan penghubung, urutan: 1↔2, 1↔3, 2↔4, 3↔4
export const SPRINKLE_COST = 3       // biaya sebar kuaci per kandang yang ditebari
export const RIDE_HUNGER_COST = 2    // lapar bertambah tiap selesai main roda/perosotan/terowongan
export const RIDE_HYGIENE_COST = 1.5 // bulu makin kotor tiap selesai main wahana
export const SENIOR_GRACE_MS = 6 * 3600000 // lama hidup setelah fase Senior dimulai sebelum faktor usia tua mulai menggerogoti kesehatan
export const OLD_AGE_DECAY = 0.35    // penurunan health per detak (6 dtk) karena usia tua: 100 → 0 dalam ± 29 menit
export const BREEDS_MAX = 3          // jatah kawin per hamster (setelah itu pensiun)
export const BREED_CD_MS = 3600000   // jeda kawin 1 jam
export const SEED_HUNGER = 18        // kenyang per kuaci
export const SEED_HAPPY = 8          // senang per kuaci
export const SEEDS_PER_SPRINKLE = 7  // jumlah kuaci sekali tebar
export const MAX_SEEDS_PER_CAGE = 14 // batas kuaci aktif (belum dimakan) per kandang
export const SEED_FULL = 95          // kenyang >= ini: hamster biasa mengabaikan kuaci (kecuali Rakus)
// ---- Kotoran hamster ----
export const POOP_MAX_PER_CAGE = 8   // maksimal butir kotoran di lantai satu kandang
export const POOP_CLEAN_REWARD = 3   // koin per kotoran yang dibersihkan
export const POOP_HYGIENE_CLEAN = 2  // kebersihan hamster di kandang itu naik per kotoran dibersihkan
export const POOP_HYGIENE_DECAY = 0.1 // kebersihan turun per detak per butir kotoran yang dibiarkan
// ---- Obesitas (khusus Rakus) ----
export const OBESE_AT = 50           // obesity >= ini: status Obesitas
export const OBESITY_PER_SEED = 18   // naik tiap makan kuaci saat kenyang >= 90
export const OBESITY_WHEEL_LOSS = 12 // turun tiap selesai lari di roda
export const OBESITY_TRAMPOLINE_LOSS = 8 // turun tiap selesai satu sesi lompat di trampolin (sedikit di bawah roda)
export const OBESITY_HUNGRY_LOSS = 1.5 // turun per detak saat kenyang < 60
export const OBESITY_SCALE_MAX = 1.38  // pengali lebar/kedalaman badan 3D saat obesity = 100
export const BRUSH_COST = 10         // biaya sikat
export const BRUSH_GAIN = 35         // hygiene per sikat
export const MED_COST = 85           // biaya obat

// ---- Hidrasi / botol minum ----
export const WATER_COST = 2          // biaya isi ulang botol minum satu kandang (kembali ke 100%)
export const WATER_PER_SIP = 4       // % air botol yang berkurang tiap satu tegukan
export const SIP_THIRST = 14         // kehausan hamster turun per tegukan
// Upgrade Botol Minum (Lv. 1-5): kapasitas ×BOTTLE_CAP[lv-1]. Tiap tegukan memakai WATER_PER_SIP / kapasitas % air,
// jadi botol bertahan lebih lama (Lv. 1 = 25 tegukan per isi ulang, Lv. 5 = 100 tegukan). Berlaku untuk semua kandang.
export const BOTTLE_CAP = [1, 1.5, 2, 3, 4]
export const bottleCap = (lv) => BOTTLE_CAP[Math.min(BOTTLE_CAP.length, Math.max(1, Math.floor(lv) || 1)) - 1]
export const sipCost = (lv) => WATER_PER_SIP / bottleCap(lv) // % air yang berkurang per tegukan pada level botol `lv`
export const THIRST_RATE = 0.45      // kehausan naik per detak (6 dtk): 0 -> 100 dalam ± 22 menit
export const THIRST_SEEK = 55        // hamster mulai berjalan ke botol minum
export const THIRST_WARN = 60        // ikon & label "Haus"
export const THIRST_CRIT = 85        // dehidrasi: kesehatan mulai turun
export const DEHYDRATION_DECAY = 0.3 // penurunan health per detak saat dehidrasi
export const RIDE_THIRST_COST = 3    // haus bertambah tiap selesai main roda/perosotan/terowongan/trampolin
// ---- Trampolin (wahana berbayar: dibeli sekali di modal Upgrade Wahana, langsung terbuka untuk semua kandang) ----
export const TRAMPOLINE_PRICE = 250  // harga membuka trampolin
export const FERRIS_PRICE = 8000     // harga membuka Bianglala (berdiri di belakang meja kandang, dipakai bersama semua kandang)
export const JETCOASTER_PRICE = 12000 // harga membuka Jet Coaster (berdiri di sisi kanan meja kandang, dipakai bersama semua kandang)
export const BUMPERCAR_PRICE = 5000  // harga membuka Mobil Tabrak (berdiri di sisi kiri meja kandang, 6 mobil dipakai bersama semua kandang)
export const TRAMPOLINE_HAPPY = 8    // senang bertambah setelah selesai satu sesi lompat
export const SEX_INFO = { M: { ic: '♂️', n: 'Jantan' }, F: { ic: '♀️', n: 'Betina' } }
export const NAMES = ['Mochi', 'Koko', 'Bubu', 'Nori', 'Pudding', 'Cookie', 'Momo', 'Latte', 'Tofu', 'Boba', 'Kiki', 'Nana', 'Gizmo', 'Ciko', 'Pipo', 'Dodo']

// Ekonomi per tier (4 tier). rate = pengali koin per aksi (kuaci & wahana), price = harga adopsi,
// sell = harga jual (hamster dewasa), fee = biaya breeding (mengikuti tier tertinggi induk).
// Tier 3 Legendary dibeli dengan DIAMOND (harga per spesies di SPECIES_DEFS.gemPrice, bukan `price`); tidak bisa dikawinkan,
// jadi `fee` tidak dipakai. `sell` (koin) sengaja kecil agar diamond tidak bisa 'dicairkan' menjadi koin.
// Tier 1 murah, Tier 2 menengah, Tier 3 (Dragon) jauh lebih mahal dengan income tinggi.
export const RARITY = [
  { name: 'Common',   color: '#9CA3AF', price: 100,  rate: 1,  sell: 20,   fee: 80 },   // Campbell
  { name: 'Uncommon', color: '#3FB07F', price: 600,  rate: 3,  sell: 140,  fee: 350 },  // Golden Syrian
  { name: 'Rare',     color: '#E0709A', price: 6000, rate: 12, sell: 2500, fee: 2200 }, // Dragon Hamster
  { name: 'Legendary', color: '#F5A524', price: 0,   rate: 25, sell: 250,  fee: 0 },    // Flame, Unicorn, Golden Hamster, Demon, Moon, Sakura, Kitsune, Forest, Glacier (💎)
]

// Kunci = kunci spesies (campbell | syrian | dragon). Nama lama (robo/dwarf/...) tidak dipakai lagi.
export const BREED_LABEL = Object.fromEntries(Object.entries(SPECIES_DEFS).map(([k, d]) => [k, d.name]))
export const BREED_VOICE = Object.fromEntries(Object.entries(SPECIES_DEFS).map(([k, d]) => [k, d.voice])) // nada cicit

export const TR = ['foodie', 'sleepy', 'hyper', 'neat', 'fierce']
export const TRAIT_INFO = {
  foodie: { ic: '🍖', n: 'Rakus',   d: 'Cepat lapar, paling kencang mengejar kuaci, dan tetap makan walau sudah kenyang (rawan Obesitas 🍔)' },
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
// Biaya sebar kuaci sebanding jumlah kuaci yang benar-benar ditebar (7 butir = SPRINKLE_COST)
export const sprinkleCost = (n) => (n >= SEEDS_PER_SPRINKLE ? SPRINKLE_COST : Math.max(1, Math.ceil((SPRINKLE_COST * n) / SEEDS_PER_SPRINKLE)))
export const isObese = (h) => (h.obesity ?? 0) >= OBESE_AT
// Hamster Rakus selalu mau kuaci; hamster lain mengabaikan kuaci saat kenyang >= SEED_FULL
export const wantsSeeds = (h) => !h || h.trait === 'foodie' || h.hunger < SEED_FULL
// Kapasitas total hamster untuk `cages` kandang terbuka
export const capacityFor = (cages) => MAX_HAMSTERS + CAGE_CAP_BONUS * (clamp(Math.floor(cages) || 1, 1, CAGE_MAX) - 1)
export const tierOf = (h) => (SPECIES_BY_CODE[h.code] ? SPECIES_BY_CODE[h.code].tier : 0)
export const isLegendary = (h) => tierOf(h) >= LEGENDARY_TIER // hamster premium: tidak bisa dikawinkan
// Hamster Legendary (dibeli dengan 💎 uang asli) tidak menua sama sekali: umurnya ditahan di fase Dewasa
export const LEGEND_AGE_MS = STAGE_MS.adult + 3600000
export const agelessBornAt = (h, now = Date.now()) => (isLegendary(h) ? Math.max(h.bornAt, now - LEGEND_AGE_MS) : h.bornAt)
export { GEM_SHOP_OPEN } from './species50.js'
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
    // Identitas tetap per ekor: diturunkan dari kode varian lalu DISIMPAN, jadi warna tidak berubah saat re-render/reload
    tier: sp.tier,
    species: sp.species,
    colorVariant: sp.colorVariant,
    generation: o.generation || 1,
    trait: TR.includes(o.trait) ? o.trait : pickTrait(o.rng),
    sex: o.sex === 'M' || o.sex === 'F' ? o.sex : ((o.rng || Math.random)() < 0.5 ? 'M' : 'F'),
    bornAt: Number.isFinite(o.bornAt) ? o.bornAt : now - STAGE_MS.adult - 3600000,
    hunger: o.hunger ?? 80,
    happiness: o.happiness ?? 60,
    hygiene: 100,
    obesity: num(o.obesity, 0, 100, 0), // 0 = normal, >= OBESE_AT = Obesitas (hanya naik untuk Rakus)
    thirst: num(o.thirst, 0, 100, 10), // 0 = segar, 100 = sangat haus
    health: 100,
    isSick: false,
    breedsLeft: BREEDS_MAX,
    cdUntil: 0,
    parentIds: o.parentIds || [null, null],
    parentNames: o.parentNames || [],
    rate: o.rate ?? RARITY[sp.tier].rate,
    voice: o.voice ?? BREED_VOICE[sp.breed],
    cageIndex: Math.floor(num(o.cageIndex, 0, CAGE_MAX - 1, 0)), // kandang tempat hamster berada (0-3)
    bond: num(o.bond, 0, 1e6, 0), // poin ikatan (elus/camilan/main), lihat data/interaction.js
    petAt: 0, treatAt: 0, playAt: 0, // waktu terakhir dielus / diberi camilan / diajak main (untuk jeda)
  }
}

// Hanya field ini yang disimpan ke localStorage (start/yaw/stage adalah data runtime)
export const serializeHamster = (h) => ({
  id: h.id, name: h.name, code: h.code, tier: h.tier, species: h.species, colorVariant: h.colorVariant, generation: h.generation, trait: h.trait, sex: h.sex, bornAt: h.bornAt,
  hunger: h.hunger, happiness: h.happiness, hygiene: h.hygiene, obesity: Math.round(num(h.obesity, 0, 100, 0) * 10) / 10, thirst: h.thirst, health: h.health, isSick: !!h.isSick,
  breedsLeft: h.breedsLeft, cdUntil: h.cdUntil, parentIds: h.parentIds, parentNames: h.parentNames,
  rate: h.rate, voice: h.voice, cageIndex: Math.floor(num(h.cageIndex, 0, CAGE_MAX - 1, 0)),
  bond: Math.floor(num(h.bond, 0, 1e6, 0)), petAt: h.petAt || 0, treatAt: h.treatAt || 0, playAt: h.playAt || 0,
})

// Validasi data dari localStorage. Mengembalikan null jika spesiesnya tidak dikenal.
export function normalizeHamster(r, now = Date.now()) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) return null
  // Save lama (50 spesies) dipetakan ke varian baru; kode benar-benar asing -> dibuang
  const code = migrateCode(r.code)
  if (!code) return null
  const migrated = code !== r.code
  const base = makeHamster({ id: r.id, name: typeof r.name === 'string' && r.name ? r.name.slice(0, 24) : pickName(), code, trait: r.trait, sex: r.sex }, now)
  const ids = Array.isArray(r.parentIds) ? r.parentIds.slice(0, 2).map((x) => (typeof x === 'string' ? x : null)) : [null, null]
  while (ids.length < 2) ids.push(null)
  return {
    ...base,
    generation: Math.floor(num(r.generation, 1, 999, 1)),
    bornAt: agelessBornAt({ code, bornAt: Number.isFinite(r.bornAt) ? r.bornAt : base.bornAt }, now),
    hunger: num(r.hunger, 0, 100, 80),
    happiness: num(r.happiness, 0, 100, 60),
    hygiene: num(r.hygiene, 0, 100, 100),
    obesity: num(r.obesity, 0, 100, 0),
    thirst: num(r.thirst, 0, 100, 10),
    health: num(r.health, 0, 100, 100),
    isSick: !!r.isSick,
    breedsLeft: Math.floor(num(r.breedsLeft, 0, BREEDS_MAX, BREEDS_MAX)),
    cdUntil: Math.min(num(r.cdUntil, 0, Infinity, 0), now + BREED_CD_MS), // jeda kawin tak pernah lebih dari 1 jam ke depan (save dari jam dipercepat / jam perangkat maju)
    parentIds: ids,
    parentNames: Array.isArray(r.parentNames) ? r.parentNames.filter((x) => typeof x === 'string').slice(0, 2) : [],
    rate: migrated ? base.rate : num(r.rate, 0.1, 100, base.rate), // hamster hasil migrasi memakai rate tier baru
    voice: migrated ? base.voice : num(r.voice, 0.5, 2, base.voice),
    cageIndex: Math.floor(num(r.cageIndex, 0, CAGE_MAX - 1, 0)),
    bond: num(r.bond, 0, 1e6, 0),
    petAt: num(r.petAt, 0, Infinity, 0), treatAt: num(r.treatAt, 0, Infinity, 0), playAt: num(r.playAt, 0, Infinity, 0),
  }
}

/* ------------------------- Usia tua & kematian ----------------------- */
// Usia tua: melewati awal fase Senior + SENIOR_GRACE_MS. Setelah itu health turun terus (tanpa bisa pulih)
export const isOldAge = (h, now = Date.now()) => now - h.bornAt >= STAGE_MS.senior + SENIOR_GRACE_MS
export const isDead = (h) => h.health <= 0
// Penyebab kematian untuk pesan duka cita
export function deathCause(h, now = Date.now()) {
  if (!isLegendary(h) && isOldAge(h, now)) return 'usia tua'
  if (h.hunger <= 0) return 'kelaparan'
  if ((h.thirst ?? 0) >= THIRST_CRIT) return 'dehidrasi'
  if (h.isSick) return 'sakit yang tidak diobati'
  if (h.hygiene < 25) return 'kandang kotor yang terlantar'
  return 'terlantar'
}
// Kelelahan setelah bermain wahana: lebih cepat lapar & kotor
// `type` = 'wheel' | 'slide' | 'tunnel' | 'trampoline': lari di roda & lompat di trampolin juga membakar lemak (obesity turun)
export const applyRideWear = (h, type) => ({
  hunger: Math.max(0, h.hunger - RIDE_HUNGER_COST),
  hygiene: Math.max(0, h.hygiene - RIDE_HYGIENE_COST),
  thirst: Math.min(100, (h.thirst ?? 0) + RIDE_THIRST_COST),
  ...((type === 'wheel' || type === 'trampoline') && (h.obesity ?? 0) > 0
    ? { obesity: Math.max(0, h.obesity - (type === 'wheel' ? OBESITY_WHEEL_LOSS : OBESITY_TRAMPOLINE_LOSS)) } : {}),
})

/* ------------------------- Simulasi per detak ------------------------ */
// Port dari interval 6 detik proyek 2.5D: lapar, kotor, risiko sakit, kesehatan.
// ageStep: berapa ms umur yang "dibekukan" saat sakit (penuaan dijeda selama sakit, seperti proyek lama).
// `poops` = jumlah kotoran yang menumpuk di kandang hamster ini (menurunkan kebersihan)
export function tickHamster(h, rng = Math.random, ageStep = TICK_MS, now = Date.now(), waterEmpty = false, poops = 0) {
  const tr = h.trait
  const hunger = Math.max(0, h.hunger - (tr === 'foodie' ? 1.5 : tr === 'sleepy' ? 0.5 : 1))
  const hygiene = Math.max(0, h.hygiene - 0.5 * (tr === 'sleepy' ? 0.5 : tr === 'neat' ? 0.3 : 1) - POOP_HYGIENE_DECAY * Math.max(0, poops))
  const obesity = hunger < 60 ? Math.max(0, (h.obesity ?? 0) - OBESITY_HUNGRY_LOSS) : (h.obesity ?? 0)
  // Kehausan naik pelan; Lincah lebih cepat haus, Pemalas lebih lambat
  const thirst = Math.min(100, (h.thirst ?? 0) + THIRST_RATE * (tr === 'hyper' ? 1.25 : tr === 'sleepy' ? 0.75 : 1))
  let sick = !!h.isSick
  if (!sick && (hygiene < 25 || hunger < 20 || thirst >= 95) && rng() < 0.12) sick = true
  // health <= 0 => hamster meninggal (ditangani <App>: dihapus dari daftar + toast duka cita)
  let health = sick || hunger === 0
    ? Math.max(0, h.health - 100 / 300)
    : hunger > 70 && hygiene > 70 && thirst < 70 ? Math.min(100, h.health + 2)
    : hunger >= 50 && thirst < THIRST_CRIT ? Math.min(100, h.health + 0.5)
    : h.health
  // Dehidrasi: kesehatan turun terus sampai hamster sempat minum
  if (thirst >= THIRST_CRIT) health = Math.max(0, Math.min(health, h.health) - DEHYDRATION_DECAY)
  // Botol minum kandang kosong & hamster sudah haus: kesehatan ikut tergerus pelan
  if (waterEmpty && thirst >= 40) health = Math.max(0, health - 0.12)
  // Usia tua: kesehatan terus menurun dan tidak bisa pulih, hingga wafat
  if (!isLegendary(h) && isOldAge(h, now)) health = Math.max(0, Math.min(health, h.health) - OLD_AGE_DECAY)
  const bad = sick || hunger < 30 || hygiene < 30 || thirst >= THIRST_CRIT
  let happiness = bad ? Math.max(0, h.happiness - 1) : h.happiness > 30 ? h.happiness - 0.2 : h.happiness
  if (waterEmpty && thirst >= 40) happiness = Math.max(0, happiness - 0.6)
  return { ...h, hunger, hygiene, obesity, thirst, health, happiness, isSick: sick, bornAt: agelessBornAt(h, now) + (sick && !isLegendary(h) ? ageStep : 0) }
}

// Hamster cukup haus untuk berjalan ke botol minum?
export const isThirsty = (h) => (h.thirst ?? 0) >= THIRST_SEEK
// Efek 1 tegukan dari botol minum
export const drinkEffect = (h) => ({
  thirst: Math.max(0, (h.thirst ?? 0) - SIP_THIRST),
  happiness: Math.min(100, h.happiness + 0.5),
})

// Efek memakan 1 kuaci
export const eatEffect = (h) => ({
  hunger: Math.min(100, h.hunger + SEED_HUNGER),
  happiness: Math.min(100, h.happiness + SEED_HAPPY),
  // Rakus yang tetap makan saat sudah kenyang (>= 90) jadi gemuk
  ...(h.trait === 'foodie' && h.hunger >= 90 ? { obesity: Math.min(100, (h.obesity ?? 0) + OBESITY_PER_SEED) } : {}),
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
  if (isObese(h)) m *= 0.75 // Obesitas: gerak lebih lambat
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
  if (isLegendary(h) && stage === 'adult') return { stage, next: null, remain: 0, pct: 100, age, ageless: true } // Legendary: abadi
  const lo = marks[i], hi = marks[i + 1]
  return { stage, next: ['juvenile', 'adult', 'senior'][i], remain: hi - age, pct: clamp(((age - lo) / (hi - lo)) * 100, 0, 100), age }
}

/* ----------------------------- Breeding ------------------------------ */
export const breedFee = (A, B) => RARITY[Math.max(tierOf(A), tierOf(B))].fee

export function isBreedReady(h, now) {
  return !isLegendary(h) && stageFromBornAt(h.bornAt, now) === 'adult' && h.hunger >= 50 && h.hygiene >= 40 && !h.isSick && h.breedsLeft > 0 && (h.cdUntil || 0) <= now
}

export function isInbred(A, B) {
  const pa = A.parentIds || [], pb = B.parentIds || []
  return pa.includes(B.id) || pb.includes(A.id) || pa.some((x) => x && pb.includes(x))
}

// Mengembalikan alasan tidak bisa kawin (string), atau '' jika boleh.
// `max`: kapasitas total hamster (naik saat kandang diekspansi)
export function breedBlock(A, B, { now, coins, count, max = MAX_HAMSTERS }) {
  if (!A || !B || A.id === B.id) return 'Pilih dua hamster yang berbeda'
  for (const h of [A, B]) if (isLegendary(h)) return `${h.name} (Legendary) tidak bisa dikawinkan`
  if (A.sex === B.sex) return 'Butuh pasangan jantan & betina'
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

// Tabel peluang dasar tier anak [Common, Uncommon, Rare] (Legendary tidak pernah lahir dari breeding) menurut rata-rata tier induk
const TBL = [[85, 14, 1], [30, 50, 20], [10, 40, 50]]
export const COLOR_INHERIT = 0.35 // peluang anak mewarisi warna salah satu induk bila tier anak sama dengan tier induk itu

// Genetika: tier anak dulu, lalu salah satu dari 5 varian warna di tier itu.
// Naik tier maksimal 1 tingkat di atas induk tertinggi; inbreeding memangkas peluang naik tier.
// Spesies/warna yang belum pernah ditemukan 2x lebih mungkin muncul.
export function rollOffspring(A, B, rng = Math.random, seen = []) {
  const tA = tierOf(A), tB = tierOf(B)
  const p = TBL[Math.min(TBL.length - 1, Math.floor((tA + tB) / 2))].slice()
  const inb = isInbred(A, B)
  const df = A.hygiene < 60 || B.hygiene < 60 ? 0.9 : 1
  const rt = Math.max(tA, tB)
  const mb = (((A.trait === 'foodie' && A.hunger >= 90) || (B.trait === 'foodie' && B.hunger >= 90)) ? 5 : 0)
    + ((A.trait === 'fierce' || B.trait === 'fierce') ? 6 : 0)
  for (let i = 0; i < p.length; i++) {
    const cp = i === rt + 1 ? (10 + mb) * (inb ? 0.5 : 1) * df : i > rt + 1 ? 0 : 100
    if (p[i] > cp) { p[Math.min(rt, p.length - 1)] += p[i] - cp; p[i] = cp }
  }
  let r = rng() * p.reduce((a, b) => a + b, 0), t = 0
  for (let i = 0; i < p.length; i++) { r -= p[i]; if (r < 0) { t = i; break } t = i }
  // Warna: kadang mewarisi dari induk yang setier dengan anak, selain itu acak dari 5 varian tier itu
  const sameTier = [A, B].filter((h) => tierOf(h) === t && SPECIES_BY_CODE[h.code])
  const pick = sameTier.length && rng() < COLOR_INHERIT
    ? SPECIES_BY_CODE[sameTier[Math.floor(rng() * sameTier.length)].code]
    : randomVariant(t, rng, seen, { breed: true }) // breeding: warna langka khusus breeding bisa muncul
  return { code: pick.code, tier: t, isNew: !seen.includes(pick.code), inbred: inb }
}

/* --------------------------- Jual / status --------------------------- */
const SELL_STAGE = { baby: 0.5, juvenile: 0.75, adult: 1, senior: 0.7 }
export const sellValue = (h, now) => Math.round(RARITY[tierOf(h)].sell * SELL_STAGE[stageFromBornAt(h.bornAt, now)])

// Ikon status di atas kepala hamster 3D
export function statusIcons(h, { sleeping = false, now = Date.now() } = {}) {
  let s = ''
  if (h.isSick) s += '🤢'
  if (isObese(h)) s += '🍔'
  if (h.hygiene < 45) s += '💩'
  if (h.hunger < 30) s += '🍽️'
  if ((h.thirst ?? 0) >= THIRST_WARN) s += '🥵'
  if (h.happiness < 25 && !h.isSick) s += '😢'
  if (sleeping) s += '💤'
  if (isBreedReady(h, now)) s += '❤️'
  return s
}

/* ------------------- Tutorial terpandu & Buku Panduan ------------------ */
export const TUTORIAL_KEY = 'hamster_tycoon_tutorial_done'          // '1' = tutorial sudah selesai
export const TUTORIAL_REWARD_KEY = 'hamster_tycoon_tutorial_rewarded' // bonus hanya diberikan sekali per permainan baru
export const TUTORIAL_REWARD = 25                                     // bonus koin saat 6 langkah selesai
// allow = id tombol/objek yang boleh diklik pada langkah itu (selain tombol selalu-aktif: panduan, kamera, label, suara)
// Langkah 2 mengizinkan tombol "Bersihkan/Sikat" di kartu profil (diatur langsung di <ProfileCard>)
export const TUTORIAL_STEPS = [
  { id: 1, title: 'Kenali hamstermu', allow: [],
    text: 'Klik salah satu hamster di Kandang 1 (labelnya berkedip) untuk membuka kartu profil. Perhatikan bar 💧 Hidrasi, 😊 Senang, 🧼 Bersih, dan ❤️ Sehat.' },
  { id: 2, title: 'Rawat bulunya', allow: [],
    text: 'Di kartu profil, klik 🧼 Bersihkan/Sikat. Kalau hamster sudah bersih, cukup tutup kartu profil dengan ✕.' },
  { id: 3, title: 'Beri makan', allow: ['seeds'],
    text: 'Klik 🌻 Sebar Kuaci. Hamster di Kandang 1 akan berlari mengejar kuaci; makin lapar, makin kencang.' },
  { id: 4, title: 'Cek air minum', allow: ['water'],
    text: 'Klik botol minum 3D di kandang atau tombol 💧 Isi Air untuk memastikan stok air penuh.' },
  { id: 5, title: 'Ajak bermain', allow: ['slide', 'wheel', 'tunnel'],
    text: 'Klik salah satu tombol wahana: 🎢 Perosotan, 🎡 Roda, atau 🚇 Terowongan.' },
  { id: 6, title: 'Toko & upgrade', allow: ['book', 'upgrade'],
    text: `Buka 📖 Ensiklopedia & Toko atau 🏪 Upgrade Wahana, lalu tutup lagi untuk menyelesaikan tutorial dan klaim +${TUTORIAL_REWARD} 🪙.` },
]

// Isi Buku Panduan: 6 bab mekanik utama (angka diambil dari konstanta di atas agar selalu sinkron)
/* ===================== HADIAH LOGIN & MISI HARIAN =====================
   Murni logika (tanpa React) supaya mudah diuji. "Hari" = tanggal kalender lokal perangkat (YYYY-MM-DD).
   - Login: deret 7 hari berurutan; terlewat sehari = deret kembali ke hari 1. Jam perangkat diputar MUNDUR tidak bisa mengambil lagi.
   - Misi: 3 misi acak-tapi-deterministik per tanggal (jenis berbeda). Sasaran & hadiah dibekukan saat dibuat (disimpan di save) dan
     disesuaikan dengan kekuatan pemain (jumlah rate hamster) saat itu. Selesaikan ketiganya -> bonus diamond. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const prevDayKey = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(y, m - 1, d, 12) // tengah hari: aman dari pergeseran DST
  t.setDate(t.getDate() - 1)
  return dayKey(t)
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

// Hadiah per hari ke-1..7 dalam deret (hari ke-8 kembali memakai hadiah hari ke-1, dst.)
export const LOGIN_REWARDS = [
  { coins: 60 }, { coins: 90 }, { coins: 130 }, { coins: 180 }, { coins: 250 }, { coins: 350 },
  { coins: 800 }, // 💎 tidak diberikan gratis: 💎 hanya dari pembelian (Play Store)
]
export const MISSION_BONUS_COINS = 150 // bonus koin bila ketiga misi hari itu sudah diambil (💎 hanya dari pembelian)

export function normalizeLogin(r) {
  const last = r && typeof r.last === 'string' && DAY_RE.test(r.last) ? r.last : null
  const streak = r && Number.isFinite(r.streak) ? Math.min(9999, Math.max(0, Math.floor(r.streak))) : 0
  return last ? { last, streak: Math.max(1, streak) } : { last: null, streak: 0 }
}
// Status klaim login pada tanggal `today`: bisa diambil? hari ke berapa? hadiah mana yang disorot?
export function loginStatus(login, today) {
  const { last, streak } = normalizeLogin(login)
  const claimedToday = last === today
  const blocked = !!last && last > today // jam perangkat diputar mundur: tidak boleh klaim ulang
  const next = !last ? 1 : last === prevDayKey(today) ? streak + 1 : 1
  const cur = claimedToday || blocked ? Math.max(1, streak) : next // hari ke-N yang sedang ditampilkan
  return { canClaim: !claimedToday && !blocked, claimedToday: claimedToday || blocked, next, idx: (cur - 1) % LOGIN_REWARDS.length, streak }
}

// Jenis misi. goals/base diindeks per tingkat kesulitan (0 mudah .. 2 sulit); `earn` dihitung dari kekuatan pemain
export const MISSION_TYPES = {
  eat:      { ic: '🌻', text: (g) => `Hamster memakan ${g} kuaci`,                goals: [6, 10, 15], base: [50, 80, 110] },
  poop:     { ic: '🧹', text: (g) => `Bersihkan ${g} kotoran`,                    goals: [4, 6, 8],   base: [40, 60, 80] },
  refill:   { ic: '💧', text: (g) => `Isi ulang botol minum ${g}×`,               goals: [1, 2, 3],   base: [20, 35, 50] },
  ride:     { ic: '🎢', text: (g) => `Hamster menyelesaikan ${g} permainan wahana`, goals: [4, 6, 9], base: [60, 90, 130] },
  brush:    { ic: '🪥', text: (g) => `Sikat hamster ${g}×`,                       goals: [1, 2, 2],   base: [40, 70, 70] },
  sprinkle: { ic: '🌱', text: (g) => `Tebar kuaci ${g}×`,                         goals: [1, 2, 3],   base: [30, 50, 70] },
  earn:     { ic: '🪙', text: (g) => `Kumpulkan ${g.toLocaleString('id-ID')} 🪙 dari hamster`, goals: null, base: [60, 90, 120] },
}
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const mulberry32 = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

// 3 misi untuk tanggal `day`. ctx.rateSum = jumlah rate semua hamster (menentukan skala sasaran koin & hadiah)
export function makeMissions(day, ctx = {}) {
  const rateSum = Math.max(2, Number(ctx.rateSum) || 2)
  const rnd = mulberry32(hashStr(day))
  const types = Object.keys(MISSION_TYPES)
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [types[i], types[j]] = [types[j], types[i]] }
  const scale = Math.min(4, Math.max(1, 1 + (rateSum - 2) / 20))
  const list = types.slice(0, 3).map((type) => {
    const def = MISSION_TYPES[type], tier = Math.floor(rnd() * 3)
    const goal = def.goals ? def.goals[tier] : Math.round((Math.max(60, rateSum * 15) * [1, 2, 3.5][tier]) / 10) * 10
    return { type, goal, reward: Math.max(5, Math.round((def.base[tier] * scale) / 5) * 5) }
  })
  return { day, list, prog: [0, 0, 0], claimed: [false, false, false], bonus: false }
}
export function normalizeMissions(r) {
  if (!r || typeof r.day !== 'string' || !DAY_RE.test(r.day) || !Array.isArray(r.list) || r.list.length !== 3) return null
  const list = r.list.map((m) => (m && MISSION_TYPES[m.type] && Number.isFinite(m.goal) && m.goal > 0 && Number.isFinite(m.reward) && m.reward > 0
    ? { type: m.type, goal: Math.floor(m.goal), reward: Math.floor(m.reward) } : null))
  if (list.some((m) => !m)) return null
  const prog = list.map((m, i) => Math.min(m.goal, Math.max(0, Math.floor(Number(r.prog && r.prog[i])) || 0)))
  const claimed = list.map((_, i) => !!(r.claimed && r.claimed[i]) && prog[i] >= list[i].goal) // tidak bisa "sudah diambil" tanpa selesai
  return { day: r.day, list, prog, claimed, bonus: !!r.bonus && claimed.every(Boolean) }
}
// Tambah progres semua misi bertipe `type` (mengembalikan objek baru; sasaran jadi batas atas)
export function addMissionProgress(M, type, n = 1) {
  if (!M || !(n > 0)) return M
  if (!M.list.some((m, i) => m.type === type && M.prog[i] < m.goal)) return M
  return { ...M, prog: M.prog.map((p, i) => (M.list[i].type === type ? Math.min(M.list[i].goal, p + n) : p)) }
}

/* ===================== KOSMETIK (dibeli dengan 💎, hanya tampilan) =====================
   Tidak memengaruhi koin, kecepatan, atau peluang apa pun. Dibeli sekali, tersimpan permanen (tidak ikut reset progres seperti diamond),
   bisa dipasang/ganti kapan saja. `skin` = parameter gambar untuk lapisan render; `css` = pratinjau kecil di toko.
   Catatan: kepemilikan masih tersimpan di perangkat; saat nanti ada server diamond, pindahkan juga daftar `owned` ke server. */
export const COSMETIC_KINDS = [
  { id: 'balloon', ic: '🎈', name: 'Warna Balon', hint: 'Balon udara yang menjemput hamster ke wahana' },
  { id: 'floor',   ic: '🪵', name: 'Tema Lantai', hint: 'Alas semua kandang' },
]
export const COSMETICS = {
  balloon: [
    { id: 'classic', name: 'Klasik', price: 0, desc: 'Warna mengikuti kandang', skin: { kind: 'classic' },
      css: 'linear-gradient(90deg,#ef6f6c 0 25%,#f6c453 25% 50%,#7bc47f 50% 75%,#6fb1e0 75%)' },
    { id: 'rainbow', name: 'Pelangi', price: 40, desc: 'Pita enam warna', skin: { kind: 'gores', colors: ['#ef4444', '#f59e0b', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'], repeat: 2 },
      css: 'linear-gradient(90deg,#ef4444 0 17%,#f59e0b 17% 33%,#facc15 33% 50%,#22c55e 50% 67%,#3b82f6 67% 83%,#8b5cf6 83%)' },
    { id: 'night', name: 'Malam Berbintang', price: 60, desc: 'Biru malam bertabur bintang', skin: { kind: 'dots', base: '#1b2559', dot: '#ffd84d', shape: 'star' },
      css: 'radial-gradient(circle at 30% 30%,#ffd84d 0 5%,transparent 6%),radial-gradient(circle at 68% 58%,#ffd84d 0 4%,transparent 5%),radial-gradient(circle at 40% 78%,#ffd84d 0 3%,transparent 4%),#1b2559' },
    { id: 'hearts', name: 'Hati Pink', price: 60, desc: 'Merah muda penuh hati', skin: { kind: 'dots', base: '#f7a8c6', dot: '#ffffff', shape: 'heart' },
      css: 'radial-gradient(circle at 32% 34%,#fff 0 6%,transparent 7%),radial-gradient(circle at 66% 60%,#fff 0 5%,transparent 6%),radial-gradient(circle at 40% 80%,#fff 0 4%,transparent 5%),#f7a8c6' },
    { id: 'melon', name: 'Semangka', price: 50, desc: 'Belang hijau segar', skin: { kind: 'gores', colors: ['#2f8f46', '#9be37a'], repeat: 6 },
      css: 'repeating-linear-gradient(90deg,#2f8f46 0 7px,#9be37a 7px 14px)' },
    { id: 'gold', name: 'Emas', price: 100, desc: 'Berkilau logam', skin: { kind: 'solid', color: '#e8b923', metalness: 0.75, roughness: 0.3 },
      css: 'linear-gradient(135deg,#f7e08a,#e8b923 50%,#b8860b)' },
  ],
  floor: [
    { id: 'chips', name: 'Serutan Kayu', price: 0, desc: 'Alas bawaan', skin: { kind: 'chips' }, css: '#e8c89b' },
    { id: 'sand', name: 'Pasir Pantai', price: 40, desc: 'Hangat seperti di pantai', skin: { kind: 'speckle', base: '#e9d7a8', palette: ['#d8c08a', '#f3e6bf', '#c9b077'], ripples: '#d9c392' },
      css: 'radial-gradient(circle at 25% 30%,#f3e6bf 0 5%,transparent 6%),radial-gradient(circle at 70% 65%,#c9b077 0 4%,transparent 5%),#e9d7a8' },
    { id: 'grass', name: 'Rumput Hijau', price: 40, desc: 'Padang rumput mini', skin: { kind: 'grass', base: '#6aa84f', palette: ['#4f8f3a', '#7bc15a', '#5da03f'] },
      css: 'repeating-linear-gradient(80deg,#4f8f3a 0 3px,#7bc15a 3px 6px),#6aa84f' },
    { id: 'snow', name: 'Salju', price: 50, desc: 'Putih berkilau', skin: { kind: 'speckle', base: '#f4f8fc', palette: ['#dbe7f3', '#ffffff', '#cfdcea'], sparkle: true },
      css: 'radial-gradient(circle at 30% 35%,#cfdcea 0 5%,transparent 6%),radial-gradient(circle at 68% 62%,#dbe7f3 0 6%,transparent 7%),#f4f8fc' },
    { id: 'flower', name: 'Taman Bunga', price: 70, desc: 'Rumput dengan bunga warna-warni', skin: { kind: 'grass', base: '#6aa84f', palette: ['#4f8f3a', '#7bc15a', '#5da03f'], flowers: ['#ff8fb8', '#ffe066', '#ffffff', '#b79cff'] },
      css: 'radial-gradient(circle at 28% 32%,#ff8fb8 0 7%,transparent 8%),radial-gradient(circle at 70% 60%,#ffe066 0 7%,transparent 8%),radial-gradient(circle at 45% 80%,#b79cff 0 6%,transparent 7%),#6aa84f' },
    { id: 'galaxy', name: 'Galaksi', price: 100, desc: 'Langit malam di lantai kandang', skin: { kind: 'galaxy', base: '#14163a' },
      css: 'radial-gradient(circle at 25% 30%,#fff 0 3%,transparent 4%),radial-gradient(circle at 70% 55%,#ffe9a8 0 3%,transparent 4%),radial-gradient(circle at 50% 80%,#7c5cff55 0 25%,transparent 40%),#14163a' },
  ],
}
const COS_KIND_IDS = COSMETIC_KINDS.map((k) => k.id)
export const cosmeticItem = (kind, id) => (COSMETICS[kind] || []).find((x) => x.id === id) || null
export const defaultCosmetics = () => ({ owned: { balloon: ['classic'], floor: ['chips'] }, equipped: { balloon: 'classic', floor: 'chips' } })
export function normalizeCosmetics(r) { // data rusak / save lama -> bawaan; id tak dikenal dibuang; yang terpasang harus dimiliki
  const d = defaultCosmetics()
  for (const k of COS_KIND_IDS) {
    const raw = r && r.owned && Array.isArray(r.owned[k]) ? r.owned[k] : []
    d.owned[k] = [...new Set([d.owned[k][0], ...raw.filter((id) => cosmeticItem(k, id))])]
    const eq = r && r.equipped && r.equipped[k]
    d.equipped[k] = d.owned[k].includes(eq) ? eq : d.owned[k][0]
  }
  return d
}
// Beli = tambah kepemilikan + langsung dipasang (pengurangan diamond dilakukan pemanggil setelah cek saldo); pasang hanya jika sudah dimiliki
export const purchaseCosmetic = (c, kind, id) => ({
  owned: { ...c.owned, [kind]: c.owned[kind].includes(id) ? c.owned[kind] : [...c.owned[kind], id] },
  equipped: { ...c.equipped, [kind]: id },
})
export const equipCosmetic = (c, kind, id) => (c.owned[kind].includes(id) ? { ...c, equipped: { ...c.equipped, [kind]: id } } : c)

export const GUIDE_CHAPTERS = [
  { ic: '🎥', n: 'Kontrol Kamera & Kandang Aktif', p: [
    'Seret untuk memutar kamera, gulir atau cubit untuk zoom, seret dua jari/klik kanan untuk menggeser.',
    'Tombol 🎥 Kamera (1–4 / Semua) memindahkan sudut pandang ke kandang yang dipilih.',
    'Jika kandangmu lebih dari satu, 🎯 Kandang aktif menentukan kandang target Sebar Kuaci & Isi Air.',
    'Klik hamster untuk membuka kartu profil; klik area kosong untuk menutupnya.',
  ] },
  { ic: '🌻', n: 'Pemberian Makan Kuaci', p: [
    `Sebar Kuaci (${SPRINKLE_COST} 🪙) menebar 7 kuaci di kandang aktif; hanya hamster di kandang itu yang mengejarnya.`,
    `Tiap kuaci: +${SEED_HUNGER} kenyang, +${SEED_HAPPY} senang, plus koin sesuai tier (rate) hamster. Maksimal ${MAX_SEEDS_PER_CAGE} kuaci aktif per kandang.`,
    `Hamster yang sudah kenyang (≥ ${SEED_FULL}) mengabaikan kuaci. Khusus Rakus tetap makan, tetapi makan saat kenyang ≥ 90 menaikkan Obesitas 🍔: badan membulat dan geraknya lambat. Ajak lari di roda atau kurangi kuaci agar langsing kembali.`,
    'Hamster lapar dan yang berkepribadian Rakus berlari lebih kencang. Kenyang rendah memunculkan ikon 🍽️; jika habis, kesehatan terus turun.',
  ] },
  { ic: '💧', n: 'Botol Minum & Hidrasi', p: [
    `Tiap kandang punya botol minum. Hamster yang haus (≥ ${THIRST_SEEK}) berjalan ke botol; tiap tegukan mengurangi ${WATER_PER_SIP}% air (Lv. 1).`,
    `💧 Upgrade Botol Minum di Toko menambah kapasitas sampai ×${BOTTLE_CAP[BOTTLE_CAP.length - 1]} (Lv. ${BOTTLE_CAP.length}), jadi air tidak cepat habis. Berlaku untuk semua kandang.`,
    `Isi ulang (${WATER_COST} 🪙) lewat tombol 💧 Isi Air, kartu profil, atau dengan mengklik botol 3D.`,
    'Botol kosong membuat hamster dehidrasi 🥵: kesehatan dan keceriaan menurun sampai ia sempat minum.',
  ] },
  { ic: '🧼', n: 'Perawatan: Sikat & Obat', p: [
    `Bersihkan/Sikat (${BRUSH_COST} 🪙) menambah ${BRUSH_GAIN} kebersihan. Gosok hamster bolak-balik sampai 100%; koin baru dipotong setelah selesai.`,
    `Hamster kotor, lapar, atau haus bisa sakit 🤢. Beri Obat (${MED_COST} 🪙) agar sembuh; selama sakit umurnya dijeda dan ia tidak bisa naik wahana.`,
    'Hamster yang terlantar (kesehatan 0) akan mati, jadi pantau bar di kartu profil.',
    `Hamster sesekali buang kotoran 💩 (maks ${POOP_MAX_PER_CAGE} per kandang). Klik kotorannya atau tombol 🧹 Bersihkan Kotoran: +${POOP_CLEAN_REWARD} 🪙 per butir dan kebersihan naik. Kotoran yang menumpuk menurunkan kebersihan hamster.`,
  ] },
  { ic: '🎡', n: 'Wahana & Upgrade', p: [
    '🎢 Perosotan, 🎡 Roda, dan 🚇 Terowongan menghasilkan koin; hamster bayi dan yang sakit tidak boleh bermain.',
    'Selesai bermain, hamster jadi lebih lapar, kotor, dan haus.',
    `🚗 Mobil Tabrak dibeli sekali (${BUMPERCAR_PRICE} 🪙) di Upgrade Wahana dan berdiri di sisi kiri meja kandang (putar kamera atau tekan tombol 🚗). Hanya 6 hamster yang bisa main sekaligus: balon udara 🎈 menurunkan hamster ke salah satu dari 6 mobil di arena, mobil melaju acak dan saling bertabrakan, lalu hamster diantar pulang dan mendapat koin. Bayi dan hamster sakit tidak boleh naik.`,
    `🚀 Jet Coaster dibeli sekali (${JETCOASTER_PRICE} 🪙) di Upgrade Wahana dan berdiri di sisi kanan meja kandang (putar kamera atau tekan tombol 🚀). Sama seperti Bianglala: balon udara 🎈 menjemput hamster dari kandang mana pun, hamster naik salah satu dari 4 kereta yang dipakai bersama sepanjang lintasan naik-turun, lalu diantar pulang dan mendapat koin. Bayi dan hamster sakit tidak boleh naik.`,
    `🎪 Bianglala dibeli sekali (${FERRIS_PRICE} 🪙) di Upgrade Wahana dan berdiri di belakang meja kandang. Hamster dari kandang mana pun dijemput balon udara 🎈, naik salah satu dari 6 gondola yang dipakai bersama, lalu diantar pulang ke tempat semula dan mendapat koin. Bayi dan hamster sakit tidak boleh naik. Level wahana menaikkan koin per perjalanan.`,
    `🤸 Trampolin dibeli sekali (${TRAMPOLINE_PRICE} 🪙) di Upgrade Wahana dan langsung muncul di semua kandang. Lv. 1–3 berupa 1 matras bundar yang dipakai 1 hamster; mulai Lv. 4 trampolin berevolusi jadi Trampolin Kembar Angka 8 (∞): 2 matras disambung leher jembatan di tengah sehingga 2 hamster bisa melompat sekaligus (tiap matras melesak sendiri). Hamster melompat 3–4 kali per sesi, tiap pantulan memberi koin (naik tiap level). Bila bentuk angka 8 menyentuh wahana lain saat upgrade, posisinya bergeser otomatis. Selesai melompat: +${TRAMPOLINE_HAPPY} senang, sedikit lapar & kotor, dan lemak ikut terbakar.`,
    '🏪 Upgrade Wahana menaikkan level (Lv. 1–5) untuk koin lebih besar. Di sana kamu juga bisa membuka kandang baru dan membeli terowongan penghubung antar-kandang.',
  ] },
  { ic: '💕', n: 'Breeding & Varian Warna', p: [
    `Syarat kawin: pasangan harus jantan ♂️ dan betina ♀️, dewasa, kenyang ≥ 50, bersih ≥ 40, sehat, jatah ${BREEDS_MAX}× per hamster, jeda 1 jam. Biaya mengikuti tier tertinggi induk.`,
    `Tier anak mengikuti tier induk dan bisa naik maksimal satu tingkat (Campbell → Syrian/Chubby → Dragon). Warna anak acak dari varian tier itu, atau ${Math.round(COLOR_INHERIT * 100)}% mewarisi warna induk. Inbreeding menurunkan peluang naik tier.`,
    '📖 Ensiklopedia & Toko memuat 4 tier: Campbell (Common), Golden Syrian & Chubby (Uncommon), Dragon Hamster (Rare), dan Legendary. Adopsi varian pilihanmu atau 🎲 acak dengan harga sesuai tier, atau temukan lewat breeding.',
    '💎 Hamster Legendary (Flame, Unicorn, Golden Hamster, Demon, Moon, Sakura, Kitsune, Forest, Glacier) tidak punya varian warna, hanya bisa dibeli dengan Diamond di Ensiklopedia & Toko, tidak bisa dikawinkan, dan tidak lahir dari breeding. Menjualnya hanya menghasilkan koin dalam jumlah kecil.',
  ] },
  { ic: '🎁', n: 'Hadiah & Misi Harian', p: [
    `Tombol 🎁 Harian: ambil hadiah login tiap hari. Login berturut-turut sampai 7 hari naik tiap hari (hari ke-7: ${LOGIN_REWARDS[6].coins} 🪙); terlewat sehari, deret kembali ke hari 1.`,
    `Tiap hari ada 3 misi baru (ganti pukul 00:00 waktu perangkat), misalnya memberi kuaci, membersihkan kotoran, atau bermain wahana. Ambil hadiah koin tiap misi setelah selesai.`,
    `Ketiga misi sudah diambil: bonus ${MISSION_BONUS_COINS} 🪙. Sasaran dan hadiah mengikuti kekuatan hamstermu saat misi dibuat.`,
  ] },
  { ic: '🎨', n: 'Kosmetik', p: [
    `Tombol 🎨 Kosmetik: ganti Warna Balon (balon udara penjemput hamster ke wahana) dan Tema Lantai (alas semua kandang) dengan 💎 Diamond. Hanya mengubah tampilan, tidak memengaruhi koin atau kecepatan.`,
    `Dibeli sekali dan langsung terpasang; kamu bisa mengganti atau kembali ke bawaan kapan saja. Diamond dan kosmetik tidak ikut hilang saat reset progres.`,
  ] },
  { ic: '🏆', n: 'Prestasi', p: [
    'Tombol 🏆 Prestasi berisi target jangka panjang: memberi kuaci, bermain wahana, breeding, mengoleksi varian, membuka kandang, dan lainnya.',
    'Setiap prestasi yang selesai bisa diklaim sekali untuk hadiah 🪙. Angka di tombol menunjukkan jumlah prestasi yang siap diklaim.',
    'Prestasi dan progresnya tidak ikut hilang saat reset progres, jadi hadiahnya tidak bisa diambil dua kali.',
  ] },
]
