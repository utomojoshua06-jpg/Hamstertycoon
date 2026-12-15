/* =====================================================================
   PRESTASI (ACHIEVEMENTS) — murni logika, tanpa React.
   - `stats` = penghitung kumulatif seumur permainan (tidak ikut hilang saat reset progres, sama seperti kosmetik),
     diisi lewat track(type, n) yang sudah dipakai misi harian (eat, earn, poop, ride, refill, brush, sprinkle, breed).
   - Prestasi lain membaca keadaan saat ini (koleksi, kandang, level wahana, Legendary).
   - Hadiah diklaim manual di modal 🏆 Prestasi; daftar `claimed` disimpan agar tidak bisa diklaim dua kali.
   Catatan Play Store: id prestasi sengaja stabil (huruf kecil, tanpa spasi) supaya nanti bisa dipetakan 1:1 ke
   ID prestasi Google Play Games Services.
   ===================================================================== */
import { GEM_SHOP_OPEN, LEGENDARY_TIER, SPECIES50, SPECIES_DEFS, SPECIES_ORDER } from './species50'

export const STAT_KEYS = ['eat', 'earn', 'poop', 'ride', 'refill', 'brush', 'sprinkle', 'breed']

// metric(ctx) -> angka progres saat ini. ctx = { stats, seen, total, hamsters, cageCount, levels, rides, legendary }
const ALL_ACHIEVEMENTS = [
  { id: 'first_seed', ic: '🌻', name: 'Camilan Pertama', desc: 'Hamster memakan 1 kuaci', goal: 1, reward: { coins: 20 }, metric: (c) => c.stats.eat },
  { id: 'seed_100', ic: '🥜', name: 'Gudang Kuaci', desc: 'Hamster memakan 100 kuaci', goal: 100, reward: { coins: 150 }, metric: (c) => c.stats.eat },
  { id: 'seed_1000', ic: '🏔️', name: 'Gunung Kuaci', desc: 'Hamster memakan 1.000 kuaci', goal: 1000, reward: { coins: 500 }, metric: (c) => c.stats.eat },
  { id: 'ride_50', ic: '🎢', name: 'Taman Bermain', desc: 'Selesaikan 50 permainan wahana', goal: 50, reward: { coins: 200 }, metric: (c) => c.stats.ride },
  { id: 'ride_500', ic: '🎡', name: 'Raja Wahana', desc: 'Selesaikan 500 permainan wahana', goal: 500, reward: { coins: 750 }, metric: (c) => c.stats.ride },
  { id: 'clean_50', ic: '🧹', name: 'Petugas Kebersihan', desc: 'Bersihkan 50 kotoran', goal: 50, reward: { coins: 150 }, metric: (c) => c.stats.poop },
  { id: 'brush_20', ic: '🧼', name: 'Salon Hamster', desc: 'Sikat hamster 20 kali', goal: 20, reward: { coins: 250 }, metric: (c) => c.stats.brush },
  { id: 'water_30', ic: '💧', name: 'Penjaga Air', desc: 'Isi ulang botol minum 30 kali', goal: 30, reward: { coins: 120 }, metric: (c) => c.stats.refill },
  { id: 'earn_10k', ic: '🪙', name: 'Pengusaha Muda', desc: 'Kumpulkan 10.000 🪙 dari hamster', goal: 10000, reward: { coins: 500 }, metric: (c) => c.stats.earn },
  { id: 'earn_100k', ic: '💰', name: 'Tycoon Sejati', desc: 'Kumpulkan 100.000 🪙 dari hamster', goal: 100000, reward: { coins: 1500 }, metric: (c) => c.stats.earn },
  { id: 'breed_1', ic: '💕', name: 'Keluarga Baru', desc: 'Berhasil mengawinkan hamster 1 kali', goal: 1, reward: { coins: 100 }, metric: (c) => c.stats.breed },
  { id: 'breed_25', ic: '🧬', name: 'Ahli Genetika', desc: 'Berhasil mengawinkan hamster 25 kali', goal: 25, reward: { coins: 750 }, metric: (c) => c.stats.breed },
  { id: 'collect_10', ic: '📖', name: 'Kolektor', desc: 'Temukan 10 varian hamster', goal: 10, reward: { coins: 250 }, metric: (c) => c.seen },
  { id: 'collect_all', ic: '👑', name: 'Ensiklopedia Lengkap', desc: 'Temukan semua varian hamster', goal: 0, reward: { coins: 2500 }, metric: (c) => c.seen, goalOf: (c) => c.total },
  { id: 'family_20', ic: '🏡', name: 'Rumah Ramai', desc: 'Punya 20 hamster sekaligus', goal: 20, reward: { coins: 300 }, metric: (c) => c.hamsters },
  { id: 'cages_4', ic: '🏰', name: 'Kerajaan Hamster', desc: 'Buka keempat kandang', goal: 4, reward: { coins: 500 }, metric: (c) => c.cageCount },
  { id: 'max_ride', ic: '⭐', name: 'Wahana Bintang 5', desc: 'Naikkan satu wahana ke Lv. 5', goal: 5, reward: { coins: 500 }, metric: (c) => c.maxLevel },
  { id: 'park_owner', ic: '🎪', name: 'Pemilik Taman Hiburan', desc: 'Miliki Bianglala, Jet Coaster, dan Mobil Tabrak', goal: 3, reward: { coins: 1000 }, metric: (c) => c.rides },
  { id: 'legend_1', ic: '💎', name: 'Sang Legenda', desc: 'Miliki 1 hamster Legendary', goal: 1, reward: { coins: 1000 }, metric: (c) => c.legendary, needsGems: true },
]

// Selama toko 💎 belum ada, prestasi yang butuh Legendary disembunyikan & "semua varian" tidak menghitung Legendary
export const ACHIEVEMENTS = ALL_ACHIEVEMENTS.filter((a) => GEM_SHOP_OPEN || !a.needsGems)
export const COLLECTIBLE_TOTAL = SPECIES50.filter((s) => GEM_SHOP_OPEN || s.tier < LEGENDARY_TIER).length
export const achGoal = (a, ctx) => (a.goalOf ? a.goalOf(ctx) : a.goal)
export const achProgress = (a, ctx) => Math.min(achGoal(a, ctx), Math.max(0, Math.floor(a.metric(ctx) || 0)))
export const achDone = (a, ctx) => achProgress(a, ctx) >= achGoal(a, ctx)

export function normalizeAch(r) {
  const stats = Object.fromEntries(STAT_KEYS.map((k) => {
    const v = r && r.stats ? Number(r.stats[k]) : 0
    return [k, Number.isFinite(v) && v > 0 ? Math.floor(v) : 0]
  }))
  const ids = new Set(ALL_ACHIEVEMENTS.map((a) => a.id))
  const claimed = r && Array.isArray(r.claimed) ? [...new Set(r.claimed.filter((id) => ids.has(id)))] : []
  const setIds = new Set(ALL_SETS.map((x) => x.id))
  const sets = r && Array.isArray(r.sets) ? [...new Set(r.sets.filter((id) => setIds.has(id)))] : []
  return { stats, claimed, sets }
}
// Tambah penghitung kumulatif (tipe tak dikenal diabaikan, objek sama dikembalikan bila tidak berubah)
export function addStat(A, type, n = 1) {
  if (!STAT_KEYS.includes(type) || !(n > 0)) return A
  return { ...A, stats: { ...A.stats, [type]: A.stats[type] + n } }
}
// Prestasi yang sudah selesai tapi hadiahnya belum diambil
export const claimableAch = (A, ctx) => ACHIEVEMENTS.filter((a) => !A.claimed.includes(a.id) && achDone(a, ctx))
export const rewardText = (r) => [r.coins ? `${r.coins.toLocaleString('id-ID')} 🪙` : '', r.gems ? `${r.gems} 💎` : ''].filter(Boolean).join(' + ')

/* ======================= HAMSTERPEDIA: SET KOLEKSI =======================
   Satu set = semua varian satu spesies (termasuk warna langka khusus breeding). Semua Legendary = satu set khusus.
   Hadiah diklaim sekali; id set disimpan di `ach.sets` (ikut tidak hilang saat reset progres). */
// 💎 hanya dari pembelian (Play Store), jadi semua hadiah dalam game berupa koin
const SET_REWARD = [{ coins: 600 }, { coins: 1500 }, { coins: 4000 }, { coins: 5000 }]
const ALL_SETS = (() => {
  const out = [], legend = []
  for (const key of SPECIES_ORDER) {
    const d = SPECIES_DEFS[key], codes = SPECIES50.filter((s) => s.species === key).map((s) => s.code)
    if (d.tier >= LEGENDARY_TIER) { legend.push(...codes); continue }
    out.push({ id: `set_${key}`, ic: '📗', name: `Set ${d.name}`, tier: d.tier, codes, reward: SET_REWARD[d.tier] })
  }
  out.push({ id: 'set_legendary', ic: '💎', name: 'Set Legendaris', tier: LEGENDARY_TIER, codes: legend, reward: SET_REWARD[LEGENDARY_TIER] })
  return out
})()
export const COLLECTION_SETS = ALL_SETS.filter((x) => GEM_SHOP_OPEN || x.tier < LEGENDARY_TIER)
export const setProgress = (set, seen) => set.codes.filter((c) => seen.includes(c)).length
