/* =====================================================================
   KATALOG HAMSTER 4 TIER (total 25 varian)
     Tier 0 Common    : Campbell                          (5 warna)
     Tier 1 Uncommon  : Golden Syrian + Chubby            (5 warna masing-masing)
     Tier 2 Rare      : Dragon                            (5 warna)
     Tier 3 Legendary : Flame, Unicorn, Golden Hamster, Demon, Moon, Sakura (TANPA varian warna, hanya bisa dibeli dengan 💎 diamond)
   (nama file & ekspor SPECIES50 dipertahankan supaya import lama tidak rusak)

   Satu file .glb per SPESIES (bukan per warna). Warna dibuat lewat color tinting:
   scene di-clone, material di-clone, lalu material.color.set(tint) per instance.
     Tier 0 Common   : Campbell Hamster      -> /models/campbell.glb
     Tier 1 Uncommon : Golden Syrian Hamster -> /models/syrian.glb
     Tier 2 Rare     : Dragon Hamster        -> /models/DragonHamster.glb   (huruf besar-kecil harus persis)
     Tier 1 (kedua)  : Chubby Hamster        -> /models/chubby.glb
     Tier 3 Legendary: Flame / Unicorn / Golden Hamster / Demon / Moon / Sakura / Kitsune / Forest / Glacier -> /models/Flame.glb, /models/Unicorn.glb, /models/Goldenhamster.glb, /models/demon.glb, /models/moon.glb, /models/sakura.glb, /models/kitsune.glb, /models/forest.glb, /models/glacier.glb

   Properti yang disimpan di state tiap hamster (lihat makeHamster di gameplay.js):
     tier         : 0 | 1 | 2 | 3
     species      : 'campbell' | 'syrian' | 'chubby' | 'dragon' | 'flame' | 'unicorn' | 'goldenhamster' | 'demon' | 'moon'
     colorVariant : 0..4 (indeks varian di spesies itu)
     code         : kode unik varian (mis. 'cmp2'); kunci ke katalog ini
   ===================================================================== */

export const TIERS = ['Common', 'Uncommon', 'Rare', 'Legendary']
// Toko 💎 belum ada (nanti lewat pembelian Play Store). Selama false: Legendary & Kosmetik tampil "Segera hadir",
// prestasi/set yang butuh Legendary disembunyikan. Ubah ke true saat pembelian 💎 sudah aktif.
export const GEM_SHOP_OPEN = false
export const LEGENDARY_TIER = 3 // tier premium: dibeli dengan diamond, tanpa varian warna, tidak bisa dikawinkan / lahir dari breeding

// Spesies: tier, model .glb, nama tampil, skala dasar, dan daftar varian warna [nama, tint]. Satu tier boleh punya >1 spesies.
// Spesies premium (`premium: true`) dibeli dengan diamond seharga `gemPrice` 💎 dan hanya punya satu varian.
// Catatan: tint mengganti color material (material.color.set). #FFFFFF = warna tekstur asli .glb.
// baseScale: model otomatis dinormalkan ke ukuran sama, jadi ini hanya pengali ukuran akhir (setel setelah melihat modelnya).
export const SPECIES_DEFS = {
  campbell: {
    tier: 0, short: 'Campbell', name: 'Campbell Hamster', model: '/models/campbell.glb', baseScale: 0.85, voice: 1.2,
    variants: [
      ['Normal', '#FFFFFF'],
      ['Opal', '#A8B5C2'],
      ['Argente', '#F2B880'],
      ['Black', '#555555'],
      ['Snow', '#F7F9FA'],
      ['Lavender', '#C9B6FF', 'breed'], // warna langka: hanya dari breeding
    ],
  },
  syrian: {
    tier: 1, short: 'Syrian', name: 'Golden Syrian Hamster', model: '/models/syrian.glb', baseScale: 1.05, voice: 1.0,
    variants: [
      ['Golden', '#FFFFFF'],
      ['Cream', '#FFF3D6'],
      ['Cinnamon', '#C97A57'],
      ['Silver Grey', '#B8BDC2'],
      ['Dark Sable', '#6E574B'],
      ['Rose Gold', '#F2B0A0', 'breed'],
    ],
  },
  chubby: {
    tier: 1, short: 'Chubby', name: 'Chubby Hamster', model: '/models/chubby.glb', baseScale: 1.0, voice: 1.1,
    variants: [ // warna contoh: ganti nama/tint sesuai tekstur chubby.glb
      ['Original', '#FFFFFF'],
      ['Cream', '#FFF3D6'],
      ['Silver', '#B8BDC2'],
      ['Chocolate', '#8A6A58'],
      ['Snow', '#F7F9FA'],
      ['Mint', '#AEEBD2', 'breed'],
    ],
  },
  dragon: {
    tier: 2, short: 'Dragon', name: 'Dragon Hamster', model: '/models/DragonHamster.glb', baseScale: 1.2, voice: 0.8,
    variants: [
      ['Flame', '#FFFFFF'],
      ['Emerald', '#50C878'],
      ['Frost', '#7FDBFF'],
      ['Obsidian', '#6A4C93'],
      ['Imperial Gold', '#FFD700'],
      ['Sapphire', '#4F7BFF', 'breed'],
    ],
  },
  // ---- Tier 3 Legendary: premium, tanpa varian warna (tint putih = warna asli .glb) ----
  flame: {
    tier: 3, premium: true, gemPrice: 300, short: 'Flame', name: 'Flame Hamster', model: '/models/Flame.glb', baseScale: 1.2, voice: 0.8,
    variants: [['Legendary', '#FFFFFF']],
  },
  unicorn: {
    tier: 3, premium: true, gemPrice: 500, short: 'Unicorn', name: 'Unicorn Hamster', model: '/models/Unicorn.glb', baseScale: 1.15, voice: 1.4,
    variants: [['Legendary', '#FFFFFF']],
  },
  goldenhamster: {
    tier: 3, premium: true, gemPrice: 400, short: 'Golden', name: 'Golden Hamster', model: '/models/Goldenhamster.glb', baseScale: 1.1, voice: 0.9,
    variants: [['Legendary', '#FFFFFF']],
  },
  demon: {
    tier: 3, premium: true, gemPrice: 600, short: 'Demon', name: 'Demon Hamster', model: '/models/demon.glb', baseScale: 1.15, voice: 0.7,
    variants: [['Legendary', '#FFFFFF']],
  },
  moon: {
    tier: 3, premium: true, gemPrice: 450, short: 'Moon', name: 'Moon Hamster', model: '/models/moon.glb', baseScale: 1.1, voice: 1.3,
    variants: [['Legendary', '#FFFFFF']],
  },
  sakura: {
    tier: 3, premium: true, gemPrice: 550, short: 'Sakura', name: 'Sakura Hamster', model: '/models/sakura.glb', baseScale: 1.1, voice: 1.35,
    variants: [['Legendary', '#FFFFFF']],
  },
  // Kitsune: ekor rubah 9 helai membuat model paling panjang, jadi baseScale sedikit lebih besar agar badannya tidak tampak kecil
  kitsune: {
    tier: 3, premium: true, gemPrice: 650, short: 'Kitsune', name: 'Kitsune Hamster', model: '/models/kitsune.glb', baseScale: 1.3, voice: 1.25,
    variants: [['Legendary', '#FFFFFF']],
  },
  forest: {
    tier: 3, premium: true, gemPrice: 450, short: 'Forest', name: 'Forest Hamster', model: '/models/forest.glb', baseScale: 1.1, voice: 0.95,
    variants: [['Legendary', '#FFFFFF']],
  },
  glacier: {
    tier: 3, premium: true, gemPrice: 500, short: 'Glacier', name: 'Glacier Hamster', model: '/models/glacier.glb', baseScale: 1.1, voice: 1.45,
    variants: [['Legendary', '#FFFFFF']],
  },
}

export const SPECIES_ORDER = ['campbell', 'syrian', 'chubby', 'dragon', 'flame', 'unicorn', 'goldenhamster', 'demon', 'moon', 'sakura', 'kitsune', 'forest', 'glacier'] // urutan tampil (tier ada di SPECIES_DEFS[k].tier)
const PREFIX = { campbell: 'cmp', syrian: 'syr', chubby: 'chb', dragon: 'drg', flame: 'flm', unicorn: 'uni', goldenhamster: 'ghm', demon: 'dmn', moon: 'mon', sakura: 'skr', kitsune: 'ksn', forest: 'fst', glacier: 'glc' }
export const MODEL_PATHS = SPECIES_ORDER.map((k) => SPECIES_DEFS[k].model)

// Skala dasar per spesies (dipakai BREED_SCALE lama oleh modul lain)
export const BREED_SCALE = Object.fromEntries(SPECIES_ORDER.map((k) => [k, SPECIES_DEFS[k].baseScale]))

// Pengali skala menurut tahap umur (dikalikan dengan baseScale)
export const AGE_SCALE = { baby: 0.6, juvenile: 0.85, adult: 1.0, senior: 0.95 }

// Batas umur tiap tahap (ms sejak lahir). Ubah angka di sini untuk menyetel tempo.
export const STAGE_MS = { juvenile: 2 * 3600000, adult: 6 * 3600000, senior: 72 * 3600000 }
// Saat game ditutup/dijeda: bayi & remaja tetap tumbuh sampai dewasa, hamster dewasa tidak menua (tidak ada yang mati saat offline)
export const shiftBornForPause = (bornAt, pausedAt, gap) => {
  const grow = Math.min(gap, Math.max(0, STAGE_MS.adult - (pausedAt - bornAt)))
  return bornAt + gap - grow
}
export const STAGES = ['baby', 'juvenile', 'adult', 'senior']

// Tahap umur dari waktu lahir: Bayi -> Remaja -> Dewasa -> Senior. Tanpa bornAt dianggap Dewasa.
export function stageFromBornAt(bornAt, now = Date.now()) {
  if (!bornAt) return 'adult'
  const age = now - bornAt
  return age < STAGE_MS.juvenile ? 'baby' : age < STAGE_MS.adult ? 'juvenile' : age < STAGE_MS.senior ? 'adult' : 'senior'
}

// Bentuk 25 entri: 'cmp1'..'cmp5', 'syr1'..'syr5', 'chb1'..'chb5', 'drg1'..'drg5', serta 'flm1', 'uni1', 'ghm1', 'dmn1', 'mon1' (Legendary)
export const SPECIES50 = SPECIES_ORDER.flatMap((key) => {
  const d = SPECIES_DEFS[key]
  return d.variants.map(([colorName, tint, flag], i) => ({
    code: `${PREFIX[key]}${i + 1}`,
    name: d.variants.length === 1 ? d.name : `${d.short} ${colorName}`, // mis. "Campbell Opal"; spesies satu-varian memakai nama spesiesnya
    short: d.short,
    premium: !!d.premium,
    gemPrice: d.gemPrice || 0, // harga dalam diamond (0 = dibeli dengan koin)
    speciesName: d.name,
    colorName,
    tier: d.tier,
    rarity: TIERS[d.tier],
    species: key,
    breed: key, // alias: BREED_LABEL / BREED_VOICE di gameplay.js memakai kunci spesies
    colorVariant: i,
    breedOnly: flag === 'breed', // warna langka: tidak dijual di toko, hanya lahir dari breeding
    model: d.model,
    face: `/faces/${key}.webp`, // foto hamster (latar transparan) untuk Toko & layar mandi; varian warna diwarnai lewat CSS
    tint,
    modelTint: d.modelTint || null, // warna khusus model 3D (null = pakai `tint`)
    emissive: '#000000', // tanpa glow; kolom dipertahankan agar UI lama tetap jalan
    glow: 0,
    baseScale: d.baseScale,
  }))
})

export const SPECIES_BY_CODE = Object.fromEntries(SPECIES50.map((s) => [s.code, s]))

export const variantsOfTier = (tier) => SPECIES50.filter((s) => s.tier === tier)
// Cari varian dari (species, colorVariant)
export const findVariant = (species, colorVariant) => SPECIES50.find((s) => s.species === species && s.colorVariant === colorVariant) || null
// Pilih 1 varian di sebuah tier secara acak (tier premium tidak dipakai untuk adopsi/breeding acak) (`avoid`/`seen` opsional: varian belum ditemukan lebih mungkin)
// `breed: true` (breeding) ikut mengundi warna langka khusus breeding dengan bobot kecil (BREED_ONLY_W); adopsi tidak pernah
export const BREED_ONLY_W = 0.6
export function randomVariant(tier, rng = Math.random, seen = [], { breed = false } = {}) {
  const pool = variantsOfTier(tier).filter((s) => breed || !s.breedOnly)
  const w = pool.map((s) => (s.breedOnly ? BREED_ONLY_W : seen.includes(s.code) ? 1 : 2))
  let r = rng() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r < 0) return pool[i] }
  return pool[pool.length - 1]
}

// Migrasi kode lama (50 spesies: c1..c10, u1..u10, r1..r10, e1..e10, l1..l10) ke varian baru.
// c -> Campbell, u -> Syrian, r/e/l -> Dragon; warna ditentukan dari nomor kode (stabil, tidak acak).
export function migrateCode(code) {
  if (SPECIES_BY_CODE[code]) return code
  const m = /^([cuerl])(\d+)$/.exec(code || '')
  if (!m) return null
  const key = m[1] === 'c' ? 'campbell' : m[1] === 'u' ? 'syrian' : 'dragon'
  return `${PREFIX[key]}${(parseInt(m[2], 10) % 5) + 1}`
}

// Visual 3D efektif sebuah hamster: dari `code`, atau dari (species + colorVariant); jika tak cocok,
// fallback ke nilai lama pada data (tint/scale) dan model Syrian.
export function speciesVisual(data) {
  const s = data && (data.code ? SPECIES_BY_CODE[data.code] : null)
    || (data && data.species ? findVariant(data.species, data.colorVariant ?? 0) : null)
  if (s) return { model: s.model, tint: s.modelTint || s.tint, emissive: s.emissive, glow: s.glow, baseScale: s.baseScale }
  return {
    model: SPECIES_DEFS.syrian.model,
    tint: (data && data.tint) || '#ffffff',
    emissive: (data && data.emissive) || '#000000',
    glow: (data && data.glow) || 0,
    baseScale: data && data.scale != null ? data.scale : 1,
  }
}
