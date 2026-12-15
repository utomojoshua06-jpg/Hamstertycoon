import { normalizeAch } from '../data/achievements'
import { CAGE_MAX, RARITY, capacityFor, makeHamster, normalizeCosmetics, normalizeHamster, normalizeLogin, normalizeMissions } from '../data/gameplay'
import { SPECIES50, SPECIES_BY_CODE, migrateCode, shiftBornForPause } from '../data/species50'
import { BRIDGES, spawnSpot } from './layout'
import { rnd } from '../core/util'

/* ------------------- Katalog spesies & ekonomi ----------------------- */
// scale   : pengali ukuran (dibungkus DI LUAR root HamsterModel, jadi skala dasar model tidak berubah)
// tint    : pengali warna material (tekstur .glb tetap terlihat)
// emissive/glow : warna & intensitas cahaya material
// code    : kode spesies di data/species50.js -> tint/emissive/glow/baseScale diambil dari sana
//           (hapus `code` untuk memakai nilai tint/emissive/glow/scale di baris ini)
// (tint/emissive/glow/scale kini selalu dari data/species50.js lewat `code`)
// stage   : tahap umur (baby | juvenile | adult | senior). Sekarang dihitung dari `bornAt` tiap hamster
//           (lihat `views` di <App>), bukan ditulis di katalog ini
// rate    : pengali pendapatan koin;  price : harga adopsi (0 = hamster awal)
// CATATAN Tahap 2: katalog ini hanya dipakai sebagai hamster awal & migrasi save v1. Adopsi sekarang
//           lewat panel "Ensiklopedia & Toko Hamster" (harga per tier ada di RARITY, data/gameplay.js).
const SPECIES_CATALOG = [
  // Sepasang hamster awal Common (tier 0, Campbell): jantan 'cmp1' (Normal) & betina 'cmp3' (Argente); kode divalidasi di defaultSave
  { id: 'startM', code: 'cmp1', name: 'Kenari', species: 'Campbell', sex: 'M', start: [-1, 0, 0.6], yaw: 0.6, voice: 1.0, price: 0 },
  { id: 'startF', code: 'cmp3', name: 'Pandan', species: 'Campbell', sex: 'F', start: [1.6, 0, -0.4], yaw: -1.2, voice: 1.2, price: 0 },
  // Hanya untuk migrasi save v1 (rate & visual kini mengikuti tier/varian di data/)
  { id: 'mochi', code: 'cmp2', name: 'Sakura Mochi', species: 'Campbell', start: [0, 0, 1.1], yaw: 2.4, voice: 1.4, price: 0 },
  { id: 'matcha', code: 'syr3', name: 'Matcha Jade', species: 'Syrian', start: [-2.2, 0, 0.2], yaw: 1.2, voice: 0.85, price: 150 },
  { id: 'honey', code: 'drg1', name: 'Honey Amber', species: 'Dragon', start: [2.4, 0, 1.0], yaw: -2.0, voice: 1.5, price: 350 },
]
const DEFAULT_UNLOCKED = SPECIES_CATALOG.filter((s) => s.price === 0).map((s) => s.id) // hanya untuk migrasi save v1
// Permainan baru / reset: HANYA sepasang hamster (1 Jantan + 1 Betina) di Kandang 1
const START_PAIR = ['startM', 'startF'] // 1 Jantan + 1 Betina, keduanya Common (Campbell)

// Wahana: base = koin dasar per aksi (sebelum dikali rate hamster & level)
const RIDES = {
  wheel: { label: 'Roda Putar', icon: '🎡', mult: 1, base: 1, unit: 'tiap 2 detik berlari' },
  slide: { label: 'Perosotan', icon: '🎢', mult: 1.5, base: 4, unit: 'per luncuran selesai' },
  tunnel: { label: 'Terowongan', icon: '🚇', mult: 2, base: 2, unit: 'per lintasan' },
  // Trampolin dibeli dulu (TRAMPOLINE_PRICE); base koin per PANTULAN (3–4 pantulan per sesi), harga upgrade = UPGRADE_BASE × mult
  trampoline: { label: 'Trampolin', icon: '🤸', mult: 1.8, base: 3, unit: 'per lompatan (3–4 lompatan tiap sesi)' },
  // Bianglala: dibeli dulu (FERRIS_PRICE); base koin per PERJALANAN (±30 dtk, balon jemputan + putaran di gondola), harga upgrade = UPGRADE_BASE × mult
  ferris: { label: 'Bianglala', icon: '🎪', mult: 3, base: 18, unit: 'per perjalanan (±30 dtk, 6 gondola dipakai bersama semua kandang)' },
  // Jet Coaster: dibeli dulu (JETCOASTER_PRICE); base koin per PERJALANAN (±40 dtk, balon jemputan + berkeliling lintasan)
  coaster: { label: 'Jet Coaster', icon: '🚀', mult: 3, base: 26, unit: 'per perjalanan (±40 dtk, 4 kereta dipakai bersama semua kandang)' },
  // Mobil Tabrak: dibeli dulu (BUMPERCAR_PRICE); base koin per PERJALANAN (±35 dtk), hanya 6 hamster sekaligus
  bump: { label: 'Mobil Tabrak', icon: '🚗', mult: 2.5, base: 22, unit: 'per perjalanan (±35 dtk, hanya 6 mobil dipakai bersama semua kandang)' },
  // Bukan wahana penghasil koin: upgrade kapasitas botol minum (lihat BOTTLE_CAP di gameplay.js). Memakai sistem level & harga yang sama.
  bottle: { label: 'Botol Minum', icon: '💧', mult: 0.8, base: 0, unit: '' },
}
const MAX_LEVEL = 5
const SEED_COIN = 2 // koin dasar per kuaci yang dimakan (dikali rate hamster)
const UPGRADE_BASE = [150, 500, 1500, 4500] // biaya Lv1→2, 2→3, 3→4, 4→5 (dikali mult wahana); naik ±3× per level
// Pengali koin wahana per level (sebelumnya = level, ×1..×5). Kini menurun bertahap agar pendapatan tidak meledak di pertengahan game
const LEVEL_MULT = [1, 1.6, 2.3, 3.1, 4]
const lvMult = (lv) => LEVEL_MULT[Math.min(LEVEL_MULT.length, Math.max(1, Math.floor(lv) || 1)) - 1]
const upgradeCost = (key, lv) => (lv >= MAX_LEVEL ? null : Math.round(UPGRADE_BASE[lv - 1] * RIDES[key].mult))

/* --------------------------- Simpan progres -------------------------- */
// v2: hamster disimpan per ekor (umur, lapar, kebersihan, sakit, sifat, silsilah) + koleksi spesies.
// Save v1 (coins/unlocked/levels) otomatis dimigrasi: hamster yang dimiliki diubah jadi hamster dewasa.
const SAVE_KEY = 'hamsterTycoon3D.save.v2'
const SAVE_KEY_V1 = 'hamsterTycoon3D.save.v1'
const DEFAULT_LEVELS = { wheel: 1, slide: 1, tunnel: 1, trampoline: 1, ferris: 1, coaster: 1, bump: 1, bottle: 1 }

// Hamster dari katalog lama (nama, spesies, rate & nada suara lama dipertahankan)
const fromLegacy = (s) => ({
  ...makeHamster({ id: s.id, name: s.name, code: s.code, voice: s.voice, sex: s.sex }),
  start: s.start, yaw: s.yaw,
})
// Tambahkan data runtime (posisi awal & arah hadap); tidak disimpan ke localStorage
const withRuntime = (h, cages = CAGE_MAX) => ({
  ...h, start: h.start || spawnSpot(), yaw: h.yaw ?? rnd(-3, 3),
  cageIndex: Math.min(h.cageIndex ?? 0, cages - 1), // `start` bersifat lokal terhadap kandang ini
})

const levelsOf = (src) => {
  const lv = (k) => Math.min(MAX_LEVEL, Math.max(1, Math.floor(src && src[k]) || 1))
  return { wheel: lv('wheel'), slide: lv('slide'), tunnel: lv('tunnel'), trampoline: lv('trampoline'), ferris: lv('ferris'), coaster: lv('coaster'), bump: lv('bump'), bottle: lv('bottle') } // save lama tanpa levels.trampoline / levels.bottle -> Lv. 1
}
const coinsOf = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 50)
const deathsOf = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const gemsOf = (v) => (Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1e9) : 0) // diamond 💎 (premium)
// Terowongan yang sudah dibeli: hanya ID valid dan kedua kandangnya terbuka
const bridgesOf = (src, cages) => [...new Set(Array.isArray(src) ? src : [])]
  .filter((id) => BRIDGES.some((b) => b.id === id && b.a < cages && b.b < cages))

const waterOf = (src) => Array.from({ length: CAGE_MAX }, (_, i) => {
  const v = Array.isArray(src) ? src[i] : undefined
  return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 100
})

function defaultSave() {
  // Pastikan kode benar-benar ada dan bertier Common (Campbell); jika tidak, pakai varian Common pertama yang tersedia
  const common = (want, avoid) => (SPECIES_BY_CODE[want] && SPECIES_BY_CODE[want].tier === 0 && want !== avoid
    ? want : SPECIES50.find((sp) => sp.tier === 0 && sp.code !== avoid).code)
  const codeM = common('cmp1'), codeF = common('cmp3', codeM)
  const hamsters = START_PAIR.map((id, i) => fromLegacy({ ...SPECIES_CATALOG.find((s) => s.id === id), code: i === 0 ? codeM : codeF }))
  return { coins: 50, gems: 0, levels: { ...DEFAULT_LEVELS }, hamsters, seen: hamsters.map((h) => h.code), eaten: 0, nextId: 1, cageCount: 1, deaths: 0, unlockedBridges: [], water: waterOf(), hasTrampoline: false, hasFerris: false, hasCoaster: false, hasBump: false, login: normalizeLogin(null), missions: null, cos: normalizeCosmetics(null), ach: normalizeAch(null) }
}

// Ubah teks save v2 menjadi state awal. Melempar error bila data rusak (ditangani loadSave)
function parseSaveV2(raw) {
  {
    {
      const d = JSON.parse(raw)
      if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('save bukan objek')
      const cageCount = Math.min(CAGE_MAX, Math.max(1, Math.floor(d.cageCount) || 1))
      const seenIds = new Set()
      // Penuaan dijeda selama game ditutup (rasa lapar/haus juga beku): geser bornAt sebesar lama tidak aktif
      const gap = Number.isFinite(d.savedAt) ? Math.max(0, Date.now() - d.savedAt) : 0
      const hamsters = (Array.isArray(d.hamsters) ? d.hamsters : [])
        .map((r) => normalizeHamster(r, Date.now()))
        .map((h) => (h && gap ? { ...h, bornAt: Math.min(shiftBornForPause(h.bornAt, d.savedAt, gap), Date.now()) } : h)) // bayi tetap tumbuh s/d dewasa; jeda kawin berjalan real-time
        .filter((h) => h && !seenIds.has(h.id) && seenIds.add(h.id))
        .slice(0, capacityFor(cageCount))
        .map((h) => withRuntime(h, cageCount))
      if (!hamsters.length) {
        // Semua hamster mati: pertahankan kandang, terowongan, ensiklopedia, dll. Jaring pengaman sama seperti di dalam game:
        // 1 hamster Common gratis hanya jika koin tidak cukup untuk adopsi Common termurah.
        const base = defaultSave(), coins = coinsOf(d.coins)
        const gift = coins < RARITY[0].price ? [{ ...base.hamsters[0], cageIndex: 0 }] : []
        return {
          coins, gems: gemsOf(d.gems), levels: levelsOf(d.levels), hamsters: gift,
          seen: [...new Set([...(Array.isArray(d.seen) ? d.seen : []).map(migrateCode), ...gift.map((h) => h.code)])].filter((c) => c && SPECIES_BY_CODE[c]),
          eaten: Number.isFinite(d.eaten) && d.eaten >= 0 ? Math.floor(d.eaten) : 0,
          nextId: Math.max(Math.floor(d.nextId) || 1, 1), cageCount, deaths: deathsOf(d.deaths),
          unlockedBridges: bridgesOf(d.unlockedBridges, cageCount), water: waterOf(d.water), hasTrampoline: d.hasTrampoline === true, hasFerris: d.hasFerris === true, hasCoaster: d.hasCoaster === true, hasBump: d.hasBump === true, login: normalizeLogin(d.login), missions: normalizeMissions(d.missions), cos: normalizeCosmetics(d.cos), ach: normalizeAch(d.ach),
          offlineGap: gap, offlinePending: pendingOf(d.offlinePending), // koin offline yang belum diambil tidak ikut hilang
        }
      }
      const maxN = hamsters.reduce((m, h) => Math.max(m, parseInt(/^H(\d+)$/.exec(h.id)?.[1] || '0', 10)), 0)
      return {
        coins: coinsOf(d.coins),
        gems: gemsOf(d.gems), // save lama tanpa properti ini = 0 diamond
        levels: levelsOf(d.levels),
        hamsters,
        seen: [...new Set([...(Array.isArray(d.seen) ? d.seen : []).map(migrateCode), ...hamsters.map((h) => h.code)])].filter((c) => c && SPECIES_BY_CODE[c]),
        eaten: Number.isFinite(d.eaten) && d.eaten >= 0 ? Math.floor(d.eaten) : 0,
        nextId: Math.max(Math.floor(d.nextId) || 1, maxN + 1),
        cageCount,
        deaths: deathsOf(d.deaths),
        unlockedBridges: bridgesOf(d.unlockedBridges, cageCount),
        water: waterOf(d.water),
        hasTrampoline: d.hasTrampoline === true, // save lama tanpa properti ini = belum dibeli
        hasFerris: d.hasFerris === true, hasCoaster: d.hasCoaster === true, hasBump: d.hasBump === true, login: normalizeLogin(d.login), missions: normalizeMissions(d.missions), cos: normalizeCosmetics(d.cos), ach: normalizeAch(d.ach),
        offlineGap: gap, // lama game ditutup (untuk pendapatan offline)
        offlinePending: pendingOf(d.offlinePending), // koin offline yang belum sempat diambil saat game ditutup
      }
    }
  }
}

const SAVE_BAK = SAVE_KEY + '.bak', SAVE_CORRUPT = SAVE_KEY + '.corrupt'
const pendingOf = (o) => (o && Number.isFinite(o.coins) && o.coins > 0
  ? { coins: Math.min(Math.floor(o.coins), 30000), ms: Number.isFinite(o.ms) ? Math.max(0, o.ms) : 0, max: Number.isFinite(o.max) ? Math.min(o.max, 30000) : Math.min(Math.floor(o.coins), 30000), workers: Number.isFinite(o.workers) ? o.workers : 0, capped: !!o.capped } : null)

function loadSave() {
  let raw = null
  try { raw = localStorage.getItem(SAVE_KEY) } catch (e) { /* storage diblokir */ }
  if (raw) {
    try {
      const s = parseSaveV2(raw)
      try { localStorage.setItem(SAVE_BAK, raw) } catch (e) { /* abaikan */ } // cadangan: save terakhir yang terbukti bisa dibaca
      return s
    } catch (err) {
      // Save rusak: JANGAN ditimpa diam-diam. Simpan salinannya, lalu pulihkan dari cadangan terakhir bila ada
      try { localStorage.setItem(SAVE_CORRUPT, raw) } catch (e) { /* abaikan */ }
      try {
        const bak = localStorage.getItem(SAVE_BAK)
        if (bak && bak !== raw) return { ...parseSaveV2(bak), saveNotice: 'restored' }
      } catch (e) { /* cadangan juga rusak */ }
      return { ...defaultSave(), saveNotice: 'lost' }
    }
  }
  try {
    const old = localStorage.getItem(SAVE_KEY_V1)
    if (old) {
      const d = JSON.parse(old)
      const owned = (Array.isArray(d.unlocked) ? d.unlocked : []).filter((id) => SPECIES_CATALOG.some((s) => s.id === id))
      const ids = [...new Set([...DEFAULT_UNLOCKED, ...owned])]
      const hamsters = SPECIES_CATALOG.filter((s) => ids.includes(s.id)).map(fromLegacy)
      return { coins: coinsOf(d.coins), gems: 0, levels: levelsOf(d.levels), hamsters, seen: hamsters.map((h) => h.code), eaten: 0, nextId: 1, cageCount: 1, deaths: 0, unlockedBridges: [], water: waterOf(), hasTrampoline: false, hasFerris: false, hasCoaster: false, hasBump: false, login: normalizeLogin(null), missions: null, cos: normalizeCosmetics(null), ach: normalizeAch(null) }
    }
  } catch (e) { /* data rusak: mulai baru */ }
  return defaultSave()
}

export { LEVEL_MULT, lvMult, SPECIES_CATALOG, DEFAULT_UNLOCKED, START_PAIR, RIDES, MAX_LEVEL, SEED_COIN, UPGRADE_BASE, upgradeCost, SAVE_KEY, SAVE_KEY_V1, DEFAULT_LEVELS, fromLegacy, withRuntime, levelsOf, coinsOf, deathsOf, gemsOf, bridgesOf, waterOf, defaultSave, loadSave }
