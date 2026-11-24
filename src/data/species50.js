/* =====================================================================
   KATALOG 50 SPESIES  (diport dari proyek 2.5D "Hamster Tycoon: 50 Species Genetics Lab")
   Semua spesies memakai model yang sama: /models/hamster.glb. Identitas visual 3D dibuat dari:
     tint      : pengali warna material (tekstur .glb tetap terlihat, jadi warnanya "dikalikan")
     emissive  : warna cahaya material (hanya terlihat jika glow > 0)
     glow      : intensitas emissive. 0 = tanpa cahaya; Rare ~0.1, Epic ~0.2-0.3, Legendary ~0.4-0.5
     baseScale : skala dasar menurut jenis (breed) hamster, 0.75 (Roborovski) s/d 1.15 (Giant)
   Catatan: karena warnanya DIKALIKAN dengan tekstur .glb, warna gelap bisa dicapai penuh, tetapi
   warna putih/pucat tidak bisa lebih terang daripada tekstur asli modelnya.
   ===================================================================== */

export const TIERS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']

// Skala dasar per jenis hamster
export const BREED_SCALE = {
  robo: 0.75,    // Roborovski / dwarf mungil
  dwarf: 0.85,   // Campbell / Winter White / Siberian
  chinese: 0.95, // Chinese hamster
  syrian: 1.05,  // Golden Syrian
  giant: 1.15,   // Syrian besar / Giant
}

// Pengali skala menurut tahap umur (dikalikan dengan baseScale)
export const AGE_SCALE = { baby: 0.6, juvenile: 0.85, adult: 1.0, senior: 0.95 }

// Batas umur tiap tahap (ms sejak lahir). Baby/Juvenile/Adult sama dengan proyek 2.5D (3 jam / 9 jam);
// Senior adalah tahap baru di 3D: mulai umur 72 jam (3 hari). Ubah angka di sini untuk menyetel tempo.
export const STAGE_MS = { juvenile: 3 * 3600000, adult: 9 * 3600000, senior: 72 * 3600000 }
export const STAGES = ['baby', 'juvenile', 'adult', 'senior']

// Tahap umur dari waktu lahir: Bayi -> Remaja -> Dewasa -> Senior. Tanpa bornAt dianggap Dewasa.
export function stageFromBornAt(bornAt, now = Date.now()) {
  if (!bornAt) return 'adult'
  const age = now - bornAt
  return age < STAGE_MS.juvenile ? 'baby' : age < STAGE_MS.adult ? 'juvenile' : age < STAGE_MS.senior ? 'adult' : 'senior'
}

// [code, nama, tier, jenis, tint, emissive, glow]
const RAW = [
  // ---- Common (glow 0)
  ['c1', 'Cokelat Klasik', 0, 'syrian', '#C9935E', '#000000', 0],
  ['c2', 'Putih Salju', 0, 'dwarf', '#FFF8F0', '#000000', 0],
  ['c3', 'Krem Capuccino', 0, 'chinese', '#E6CBA3', '#000000', 0],
  ['c4', 'Silver Pearl', 0, 'dwarf', '#C9CED6', '#000000', 0],
  ['c5', 'Topi Cokelat (Hooded)', 0, 'syrian', '#D8B896', '#000000', 0],
  ['c6', 'Bintik Kuaci (Speckled)', 0, 'robo', '#E3C9A5', '#000000', 0],
  ['c7', 'Belang Sapi (Piebald)', 0, 'chinese', '#E9E4DE', '#000000', 0],
  ['c8', 'Midnight Black', 0, 'giant', '#4A4450', '#000000', 0],
  ['c9', 'Cinnamon', 0, 'syrian', '#B5651D', '#000000', 0],
  ['c10', 'Butterscotch', 0, 'syrian', '#E8A93C', '#000000', 0],
  // ---- Uncommon (glow 0)
  ['u1', 'Panda Belang', 1, 'giant', '#D8D2CC', '#000000', 0],
  ['u2', 'Calico Belang Tiga', 1, 'syrian', '#F2C99A', '#000000', 0],
  ['u3', 'Harimau Oranye (Tabby)', 1, 'chinese', '#D9904A', '#000000', 0],
  ['u4', 'Tuxedo', 1, 'giant', '#5A5560', '#000000', 0],
  ['u5', 'Telinga Lipat (Folded Ear)', 1, 'dwarf', '#D9B48F', '#000000', 0],
  ['u6', 'Bulu Keriting (Rex)', 1, 'syrian', '#E3C7A0', '#000000', 0],
  ['u7', 'Alis Tebal (Eyebrow)', 1, 'chinese', '#B98A5E', '#000000', 0],
  ['u8', 'Kaus Kaki Putih (Mitted)', 1, 'syrian', '#D7A877', '#000000', 0],
  ['u9', 'Kura-Kura (Tortoiseshell)', 1, 'syrian', '#A8693F', '#000000', 0],
  ['u10', 'Siamese Point', 1, 'dwarf', '#E8D3BC', '#000000', 0],
  // ---- Rare (cahaya lembut)
  ['r1', 'Pastel Sakura Lop', 2, 'robo', '#FFC9D8', '#F5A8C0', 0.10],
  ['r2', 'Matcha Latte', 2, 'syrian', '#CFE8B5', '#9CC97A', 0.08],
  ['r3', 'Blueberry Tart', 2, 'robo', '#B9C8F0', '#7E95D8', 0.10],
  ['r4', 'Strawberry Shortcake', 2, 'dwarf', '#FFC4CF', '#FF8FA8', 0.10],
  ['r5', 'Mango Pudding', 2, 'syrian', '#FFE08A', '#FFB347', 0.10],
  ['r6', 'Lavender Mist', 2, 'dwarf', '#D9C8F0', '#B49BE0', 0.10],
  ['r7', 'Fluffy Angora', 2, 'giant', '#FFF3E4', '#F0E3CF', 0.08],
  ['r8', 'Caramel Macchiato', 2, 'syrian', '#D9A56A', '#C98A4A', 0.08],
  ['r9', 'Choco Mint', 2, 'chinese', '#8AD3B8', '#58B89A', 0.10],
  ['r10', 'Cotton Candy', 2, 'robo', '#FFC4E8', '#BFE3FF', 0.12],
  // ---- Epic (berpendar)
  ['e1', 'Golden Sparkle', 3, 'syrian', '#F5C842', '#FFD23F', 0.28],
  ['e2', 'Cyber Neon', 3, 'chinese', '#3A4466', '#39FFB6', 0.30],
  ['e3', 'Sakura Kitsune', 3, 'dwarf', '#FFD6E0', '#FF7FA8', 0.22],
  ['e4', 'Cloud Nimbus', 3, 'giant', '#EAF4FF', '#9DC3F0', 0.20],
  ['e5', 'Royal Velvet', 3, 'giant', '#7B3F9E', '#B070E0', 0.22],
  ['e6', 'Honeycomb', 3, 'dwarf', '#F2B33D', '#FFB300', 0.22],
  ['e7', 'Moonstone', 3, 'dwarf', '#DDE3F0', '#9FB4FF', 0.26],
  ['e8', 'Magma Ember', 3, 'syrian', '#E05A2B', '#FF5A1F', 0.32],
  ['e9', 'Forest Spirit', 3, 'chinese', '#5FA36B', '#7CFFA0', 0.22],
  ['e10', 'Crystal Ice', 3, 'dwarf', '#BDE8F5', '#7FD8FF', 0.28],
  // ---- Legendary (mistis, cahaya kuat)
  ['l1', 'Cosmic Galaxy', 4, 'dwarf', '#6B4FD0', '#7C4DFF', 0.45],
  ['l2', 'Celestial Angel', 4, 'syrian', '#FFF6D8', '#FFE9A8', 0.40],
  ['l3', 'Abyssal Pearl', 4, 'chinese', '#1F5A7A', '#4FE0D0', 0.40],
  ['l4', 'Dragon Scale', 4, 'giant', '#2F7A4A', '#E0B040', 0.40],
  ['l5', 'Starlight Unicorn', 4, 'dwarf', '#F3D4FF', '#9DE0FF', 0.42],
  ['l6', 'Timekeeper Chronos', 4, 'giant', '#8A7436', '#F5D46B', 0.38],
  ['l7', 'Aurora Borealis', 4, 'chinese', '#2A9D8F', '#B070E0', 0.45],
  ['l8', 'Phoenix Feather', 4, 'syrian', '#E8452B', '#FFB02E', 0.50],
  ['l9', 'Void Eclipse', 4, 'robo', '#2A2040', '#7C4DDB', 0.45],
  ['l10', 'Solar Flare', 4, 'syrian', '#FF9A1F', '#FFE36B', 0.50],
]

export const SPECIES50 = RAW.map(([code, name, tier, breed, tint, emissive, glow]) => ({
  code, name, tier, rarity: TIERS[tier], breed, tint, emissive, glow, baseScale: BREED_SCALE[breed],
}))

export const SPECIES_BY_CODE = Object.fromEntries(SPECIES50.map((s) => [s.code, s]))

// Visual 3D efektif sebuah hamster. Jika `data.code` cocok dengan spesies di katalog ini, nilainya diambil
// dari sini; jika tidak, dipakai nilai lama pada data itu sendiri (tint/emissive/glow/scale).
export function speciesVisual(data) {
  const s = data && data.code ? SPECIES_BY_CODE[data.code] : null
  if (s) return { tint: s.tint, emissive: s.emissive, glow: s.glow, baseScale: s.baseScale }
  return {
    tint: (data && data.tint) || '#ffffff',
    emissive: (data && data.emissive) || '#000000',
    glow: (data && data.glow) || 0,
    baseScale: data && data.scale != null ? data.scale : 1,
  }
}
