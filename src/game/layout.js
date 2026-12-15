import * as THREE from 'three'
import { CAGE_MAX } from '../data/gameplay'
import { useSyncExternalStore } from 'react'
import { GY, V, rnd } from '../core/util'

/* ------------------------- Jalur / kurva 3D -------------------------- */
const catmull = (pts) => new THREE.CatmullRomCurve3(pts, false, 'centripetal')
const FLOOR_Y = 0 // permukaan atas alas serbuk kayu (alas: center -0,15, tinggi 0,3)

/* ------------- Ukuran & posisi 4 kandang (grid 2x2) di satu meja ------------- */
const CAGE_W = 18, CAGE_D = 12, CAGE_H = 5
const CAGE_GAP = 2.5 // celah antarkandang
const CAGE_POS = [[-(CAGE_W + CAGE_GAP) / 2, (CAGE_D + CAGE_GAP) / 2], [(CAGE_W + CAGE_GAP) / 2, (CAGE_D + CAGE_GAP) / 2], [-(CAGE_W + CAGE_GAP) / 2, -(CAGE_D + CAGE_GAP) / 2], [(CAGE_W + CAGE_GAP) / 2, -(CAGE_D + CAGE_GAP) / 2]] // 1 KiriDepan, 2 KananDepan, 3 KiriBelakang, 4 KananBelakang (±10,25 / ±7,25)
const CAGE_NAMES = ['Kiri-Depan', 'Kanan-Depan', 'Kiri-Belakang', 'Kanan-Belakang']
const cageCenter = (k) => ({ x: CAGE_POS[k][0], z: CAGE_POS[k][1] })
const cageAt = (x, z) => (z < 0 ? 2 : 0) + (x > 0 ? 1 : 0) // kandang tempat titik dunia (x,z) berada
const HR = 0.28 // radius badan hamster untuk tabrakan
const SAFE_GAP = 2.5 * HR // celah minimum antar-objek / objek-dinding
const WALL_MARGIN = 0.35
const WALL_X = CAGE_W / 2 - WALL_MARGIN, WALL_Z = CAGE_D / 2 - WALL_MARGIN
const FACE_X = CAGE_W / 2 - 0.03, FACE_Z = CAGE_D / 2 - 0.03 // permukaan DALAM dinding kaca (kaca tebal 0,05 berpusat di W/2)
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const r2 = (v) => Math.round(v * 100) / 100
const nullRay = () => null // mesh overlay/halo tidak boleh menangkap klik
// Rotasi 4 arah (rot = 0..3 × 90°) di bidang XZ; identik dengan rotation.y three.js sehingga visual & collider selalu sejajar.
const rotXZ = (x, z, rot) => {
  const a = (rot & 3) * Math.PI / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a))
  return [x * c + z * s, -x * s + z * c]
}

/* =====================================================================
   LAYOUT EDITOR — data tata letak per kandang
   Setiap properti punya BINGKAI KANONIK (geometri, collider, jalur hamster, titik kunci) yang
   ditransformasikan oleh (x, z, rot) miliknya. Visual (<PropFrame>), collider, waypoint, kurva
   hamster, dan validasi semuanya dihitung dari transformasi yang SAMA -> selalu sinkron.
   ===================================================================== */
// ---- Perosotan + tangga: pivot = pusat platform. Tangga memanjang ke +Z, tabung ke +X lalu berbelok ke +Z.
// Perosotan SPIRAL & TINGGI: platform di y 3,6 (lama 2,1) + tangga 8 anak, lalu tabung lurus pendek masuk ke spiral (heliks) yang
// melingkari SATU tiang tengah: 2,25 putaran menuruni ±3,4 unit dengan jarak antar-putaran 1,5 (tabung Ø 1,1). Tapak denah spiral hanya ±Ø 3,8.
// Puncak tabung 4,57 < tinggi kandang 5. Semua angka bisa disetel di sini: SL_PLAT (tinggi), SL_SP.R (radius), SL_SP.turns (jumlah putaran).
const SL_PLAT = 3.6                              // tinggi permukaan platform
const SL_N = 8, SL_STEP_D = 0.5                  // jumlah & kedalaman anak tangga
const SL_RISE = SL_PLAT / (SL_N + 1)             // tinggi per anak tangga (platform = tingkat ke-(N+1))
const SL_FRONT = 0.8875 + SL_N * SL_STEP_D       // tepi depan anak tangga terbawah (z kanonik)
const SL_BOX = { x0: -0.8, x1: 0.8, z0: -0.8875, z1: SL_FRONT } // platform + tangga (satu kotak rata)
// Spiral: R = radius sumbu tabung; pusat (cx, cz) diletakkan di sisi TANGGA (+Z) agar tabung dari platform melengkung ke arah tangga dan
// spiral berdiri di SAMPING tangga (bukan menjauh ke belakang). Titik terjauh-ke-belakang lingkaran menyambung ke lajur lurus dari platform.
const SL_SP = { R: 1.35, turns: 2.25, cx: 3.1, cz: -0.09 + 1.35 }
const SL_Y0 = SL_PLAT + 0.42, SL_YEND = 0.5, SL_ENTRY_DROP = 0.15 // y sumbu: di platform, di mulut keluar, dan turun tipis di lajur lurus
// Sumbu tabung [x, y, z]: lajur lurus (+X) dari platform, lalu heliks (titik kontrol tiap 22,5°). Hamster meluncur di y - 0,42 (dasar tabung).
const SL_AXIS_C = (() => {
  const { R, turns, cx, cz } = SL_SP, yH0 = SL_Y0 - SL_ENTRY_DROP, n = Math.round(turns * 16)
  const pts = [[0.6, SL_Y0, -0.09], [1.35, SL_Y0 - SL_ENTRY_DROP * 0.3, -0.09], [2.1, SL_Y0 - SL_ENTRY_DROP * 0.7, -0.09]]
  for (let i = 0; i <= n; i++) {
    const t = i / n, th = t * turns * Math.PI * 2
    pts.push([cx + R * Math.sin(th), yH0 - (yH0 - SL_YEND) * t, cz - R * Math.cos(th)]) // th = 0: titik paling belakang lingkaran (menghadap +X), lalu berputar ke arah tangga (+Z)
  }
  return pts.map(([x, y, z]) => [+x.toFixed(3), +y.toFixed(3), +z.toFixed(3)])
})()
// Jalur panjat: dasar tangga -> tiap anak tangga -> platform -> mulut tabung
const SL_CLIMB_C = [[0, GY, SL_FRONT + SL_STEP_D / 2], ...Array.from({ length: SL_N }, (_, i) => [0, (i + 1) * SL_RISE, SL_FRONT - SL_STEP_D / 2 - i * SL_STEP_D]), [0, SL_PLAT, 0.5125], [0, SL_PLAT, -0.0875], [0.6, SL_PLAT, -0.0875]]
const SL_AXIS_CURVE = catmull(SL_AXIS_C.map(([x, y, z]) => V(x, y, z)))
// Tabung dipotong per ±0,9 unit mengikuti kurva SEBENARNYA (bukan poligon titik kontrol) untuk collider & validasi:
//  over  = dasar tabung cukup tinggi (sumbu >= 0,95): tidak memblokir lantai, hamster boleh lewat di bawahnya
//  hi    = dasar tabung di atas puncak lompatan trampolin (sumbu >= 3,5): aman di atas trampolin
//  mouth = potongan terakhir (mulut keluar): terbuka. Potongan rendah lainnya memblokir lantai (collider keras)
const SL_OVH_Y = 0.95, SL_HI_Y = 3.5
const SL_PTS = SL_AXIS_CURVE.getSpacedPoints(Math.ceil(SL_AXIS_CURVE.getLength() / 0.9))
const SL_SEGS = SL_PTS.slice(0, -1).map((a, i) => {
  const b = SL_PTS[i + 1], ym = Math.min(a.y, b.y)
  return { a: [a.x, a.z], b: [b.x, b.z], over: ym >= SL_OVH_Y, hi: ym >= SL_HI_Y, mouth: i === SL_PTS.length - 2 }
})
// Penyangga: tiang tengah spiral (kolom) + lengan kayu ke dasar tabung tiap ±2 titik sampel + 1 tiang di bawah lajur lurus.
// Kolom & tiang punya collider titik kecil (r + 0,03) agar hamster tidak menembusnya; lengan hanya visual (tinggi di atas kepala hamster).
const SL_POSTS = [], SL_ARMS = []
{
  const { cx, cz } = SL_SP, sp = SL_AXIS_CURVE.getLength() / (SL_PTS.length - 1), i0 = Math.ceil(2.5 / sp) // sampel ke-i0 dst = bagian spiral
  const ep = SL_PTS.find((q) => q.x >= 1.9)
  SL_POSTS.push({ x: ep.x, z: ep.z, h: ep.y - 0.55 + 0.12, r: 0.09 })
  for (let i = i0; i < SL_PTS.length; i += 2) { const q = SL_PTS[i]; if (q.y - 0.57 > 0.9) SL_ARMS.push({ x: q.x, z: q.z, y: q.y - 0.57 }) }
  SL_POSTS.push({ x: cx, z: cz, h: Math.max(...SL_ARMS.map((a) => a.y)) + 0.15, r: 0.17 })
}
// --- akhir geometri perosotan
// ---- Roda lari: pivot = pusat roda, sumbu putar X, sisi masuk terbuka di -X
const WHL = { R: 1.4, x0: -0.7, x1: 1.2 }
// ---- Trampolin: pivot = pusat. Collider lingkaran (kapsul titik, r = R), rangka cincin + 6 kaki pendek, matras elastis di y = MAT_Y.
// SAG = kedalaman maksimal matras melesak di tengah; APP = jarak titik pendekat/keluar hamster dari pusat (sisi -Z dan +Z, rotasi tidak dipakai)
const TRP = { R: 1.15, MAT_R: 0.9, MAT_Y: 0.35, SAG: 0.22, APP: 1.65 }
// Evolusi Lv. 4–5: Trampolin Kembar Angka 8 (∞). Dua matras menyamping di sumbu X lokal (±TRP_PAD_X) yang saling beririsan dan disambung leher jembatan
// di tengah. Lv. 1–3 = 1 matras di (0, 0) berkapasitas 1 hamster; Lv. 4–5 = 2 matras berkapasitas 2 hamster (tiap matras punya pusat, dip, dan occ sendiri).
const TRP_TWIN_LV = 4, TRP_PAD_X = 0.82
const trampCap = (lv) => (lv >= TRP_TWIN_LV ? 2 : 1)                                  // jumlah matras = kapasitas hamster
const trampPadX = (lv) => (lv >= TRP_TWIN_LV ? [-TRP_PAD_X, TRP_PAD_X] : [0])         // offset X lokal pusat tiap matras
// Ritme satu sesi: masuk (TR_IN dtk) -> n pantulan @ TR_CYC dtk (TR_AIR = porsi di udara, sisanya kontak/matras melesak) -> keluar (TR_OUT dtk). Tinggi lompatan naik tiap pantulan.
const TR_IN = 0.55, TR_OUT = 0.6, TR_CYC = 0.82, TR_AIR = 0.82, TR_H0 = 1.0, TR_HGAIN = 0.35
// ---- Terowongan lantai: pivot = titik tengah. Terowongan dasar = pipa LURUS pendek (2,4 unit) supaya gampang diputar 90°, digeser di Mode Edit, dan disambung ke mana saja
const TUN_PIV = { x: 0.45, z: 2.2 }
const TUN_PTS_C = [[-1.2, 0], [1.2, 0]]
const TUN_AXIS_C = catmull(TUN_PTS_C.map(([x, z]) => V(x, 0.66, z)))
// ---- Perpanjangan terowongan (berbayar, disambung dari ujung B). Potongan bebas dirakit: lurus, belok 45°/90°, tanjakan naik, turunan, lalu
// diakhiri sambungan ke lubang kaca atau "jatuhan" ke kandang sebelah (bila ujungnya sudah melewati atas dinding kaca)
const TUN_Y = 0.66            // tinggi sumbu terowongan di lantai
const TUN_EXT_MAX = 12        // maksimal potongan tambahan per kandang
const TUN_Y_MAX = 6.0         // tinggi sumbu maksimal: dasar tabung (6,0 - 0,62) harus di atas bingkai kayu atas kandang (± 5,15)
const TUN_RISE = 1.8          // naik/turun per potongan Tanjakan/Turunan
const TUN_AIR_Y = CAGE_H + 0.9 // sumbu lebih tinggi dari ini (> 5,9; dasar tabung > 5,28) = melayang di atas kaca & bingkai: boleh melintasi batas kandang
const TUN_HIGH_Y = 4.0        // sumbu lebih tinggi dari ini = jauh di atas semua wahana (tidak perlu dicek tabrakan)
const TUN_OH_Y = 1.41         // sumbu lebih tinggi dari ini = bagian di udara (tidak memblokir lantai di bawahnya)
const TUN_FLOOR_END_Y = 1.0   // ujung terowongan setinggi ini atau lebih rendah dianggap "di lantai" (boleh disambung ke lubang kaca / dimasuki dari ujung B)
const TUN_CONN_MIN = 0.2, TUN_CONN_MAX = 8 // jarak ujung -> mulut lubang kaca yang boleh disambung otomatis
const TUN_EXT_MOD = {
  S: { n: 3, step: 0.75, turn: 0, dy: 0, price: 60, label: 'Lurus', icon: '➡️' },
  L: { n: 3, step: 0.75, turn: -Math.PI / 4, dy: 0, price: 80, label: 'Belok Kiri 45°', icon: '↰' },
  R: { n: 3, step: 0.75, turn: Math.PI / 4, dy: 0, price: 80, label: 'Belok Kanan 45°', icon: '↱' },
  P: { n: 4, step: 0.75, turn: -Math.PI / 2, dy: 0, price: 110, label: 'Belok Kiri 90°', icon: '⤺' },
  Q: { n: 4, step: 0.75, turn: Math.PI / 2, dy: 0, price: 110, label: 'Belok Kanan 90°', icon: '⤻' },
  U: { n: 4, step: 0.7, turn: 0, dy: 1, price: 180, label: 'Tanjakan Naik', icon: '⬆️' },
  D: { n: 4, step: 0.7, turn: 0, dy: -1, price: 120, label: 'Turunan', icon: '⬇️' },
  // Simpangan T (3 lubang: masuk, lanjut, dan 1 cabang ke samping). Bentuknya lurus pendek; cabang keluar dari titik tengahnya.
  J: { n: 4, step: 0.6, turn: 0, dy: 0, price: 220, label: 'T Cabang Kiri', icon: '⑂', jn: 'L' },
  H: { n: 4, step: 0.6, turn: 0, dy: 0, price: 220, label: 'T Cabang Kanan', icon: '⑂', jn: 'R' },
}
const TUN_BR_MAX = 8          // maksimal potongan pada satu cabang
const TUN_BR_STUB = 1.4       // panjang corong cabang sebelum potongan pertamanya
const isJn = (c) => !!(TUN_EXT_MOD[c] && TUN_EXT_MOD[c].jn)
const TUN_EXT_CODES = Object.keys(TUN_EXT_MOD)
const TUN_EXT_STEP = 0.75     // jarak antar titik kontrol sambungan lubang kaca
// Harga potongan ke-(n+1): naik 25% tiap potongan yang sudah terpasang
const tunnelExtPrice = (code, n) => Math.round((TUN_EXT_MOD[code].price * (1 + 0.25 * n)) / 5) * 5
const TUN_BASE_CTRL = TUN_PTS_C.map(([x, z]) => [x, TUN_Y, z])
const tunEase = (u) => 0.6 * u + 0.4 * (u * u * (3 - 2 * u)) // campuran linear + smoothstep: tanjakan landai tapi menyambung mulus dengan bagian datar
// Titik kontrol potongan `ext` mulai dari (x,z) dengan arah (dx,dz) pada ketinggian y0
function extPtsFrom(ext, x, z, dx, dz, y0) {
  let y = y0
  const out = []
  ext.forEach((code) => {
    const m = TUN_EXT_MOD[code], y1 = clampN(y + m.dy * TUN_RISE, TUN_Y, TUN_Y_MAX)
    const da = m.turn / m.n // belok dibagi rata ke tiap titik kontrol -> lengkung mulus
    for (let i = 1; i <= m.n; i++) {
      if (da) { const c = Math.cos(da), sn = Math.sin(da), ndx = dx * c - dz * sn; dz = dx * sn + dz * c; dx = ndx }
      x += dx * m.step; z += dz * m.step
      out.push([x, y + (y1 - y) * tunEase(i / m.n), z])
    }
    y = y1
  })
  return out
}
function tunnelExtPts(ext) { // titik kontrol tambahan [x, y, z] (ruang kanonik) mulai dari ujung B terowongan dasar
  const e = TUN_PTS_C[TUN_PTS_C.length - 1], t = TUN_AXIS_C.getTangentAt(1)
  const l = Math.hypot(t.x, t.z) || 1
  return extPtsFrom(ext, e[0], e[1], t.x / l, t.z / l, TUN_Y)
}
const _tunCtrl = new Map()
function tunnelCtrl(ext) {
  const key = ext.join('')
  let c = _tunCtrl.get(key)
  if (!c) { c = [...TUN_BASE_CTRL, ...tunnelExtPts(ext)]; _tunCtrl.set(key, c) }
  return c
}
const tunnelEndY = (ext) => { const c = tunnelCtrl(ext); return c[c.length - 1][1] }
const hasJunction = (ext) => (ext || []).some(isJn)
// Simpangan T pada jalur utama: indeks titik kontrol di tengah potongan T, sisi cabang, posisi & arah jalur di titik itu
function tunnelJunction(ext) {
  let idx = TUN_BASE_CTRL.length - 1
  for (const code of ext || []) {
    const m = TUN_EXT_MOD[code]
    if (m.jn) {
      idx += m.n / 2
      const c = tunnelCtrl(ext), P = c[idx], A = c[idx - 1], B = c[idx + 1]
      let hx = B[0] - A[0], hz = B[2] - A[2]; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl
      const left = m.jn === 'L'
      return { idx, side: m.jn, pos: P, dir: left ? [hz, -hx] : [-hz, hx] } // dir = arah cabang (kiri = putar -90°, kanan = +90°)
    }
    idx += m.n
  }
  return null
}
const _brCtrl = new Map()
// Titik kontrol cabang (ruang kanonik): dari tengah simpangan T, corong pendek, lalu potongan cabang. null bila tak ada simpangan.
function branchCtrl(p) {
  const J = tunnelJunction(p.ext || [])
  if (!J || !p.br) return null
  const bext = p.br.ext || [], key = `${(p.ext || []).join('')}|${bext.join('')}`
  let c = _brCtrl.get(key)
  if (!c) {
    const [px, py, pz] = J.pos, [dx, dz] = J.dir
    const stub = [[px, py, pz], [px + dx * TUN_BR_STUB * 0.5, py, pz + dz * TUN_BR_STUB * 0.5], [px + dx * TUN_BR_STUB, py, pz + dz * TUN_BR_STUB]]
    c = [...stub, ...extPtsFrom(bext, px + dx * TUN_BR_STUB, pz + dz * TUN_BR_STUB, dx, dz, py)]
    _brCtrl.set(key, c)
  }
  return c
}
const TUN_EXT_BONUS = 0.1     // +10% koin per potongan yang dilewati (potongan tambahan + sambungan lubang kaca)
const TUN_CONN_PRICE = 150    // harga menyambungkan ujung terowongan ke lubang kaca penghubung (manual maupun otomatis)
const TUN_DROP_PRICE = 200    // harga memasang ujung jatuhan ke kandang sebelah
const TUN_DOCK_PRICE = 250    // harga menempelkan ujung terowongan ke dinding kaca kandang lain
const TUN_DOCK_MAXD = 6       // jarak maksimum ujung -> dinding kaca yang bisa ditempel
const TUN_DOCK_YMAX = 4.2     // ketinggian sumbu maksimum titik tempel di kaca (tabung tetap di bawah tepi atas kaca, CAGE_H = 5); ujung yang lebih tinggi diturunkan otomatis ke sini
const TUN_DOCK_COS = 0.3      // ujung harus menghadap dinding (cos sudut > 0,3 ≈ dalam kerucut 72°)
const TABLE_W = 46, TABLE_D = 34 // meja: tepi luar kandang ±19,25 / ±13,25 -> sisa 3,75 unit di tiap sisi
const TABLE_AX = TABLE_W / 2 - 1.4, TABLE_AZ = TABLE_D / 2 - 1.4 // batas sumbu terowongan di atas meja (sisa ±2,35 unit di luar dinding kandang untuk membelokkan/menurunkan/menempel)
const TUN_DROP_MULT = 3       // koin bonus mendarat = koin terowongan dasar × pengali ini
const tunnelBonus = (k) => { const t = LAYOUT.cages[k] && LAYOUT.cages[k].tunnel; return 1 + TUN_EXT_BONUS * (((t && t.ext) || []).length + (t && (t.conn || t.drop || t.dock) ? 1 : 0)) }
// Mulut lubang penghubung `id` di kandang k (koordinat lokal kandang): m = titik mulut, n = normal ke DALAM kandang; null jika lubang itu bukan milik kandang k
const bridgeMouth = (id, k) => {
  const b = BRIDGES.find((x) => x.id === id)
  if (!b || (b.a !== k && b.b !== k)) return null
  return b.a === k ? { m: b.la, n: b.na } : { m: b.lb, n: b.nb }
}
const otherCage = (id, k) => { const b = BRIDGES.find((x) => x.id === id); return b ? (b.a === k ? b.b : b.a) : null }
// Info "jatuhan": ujung terowongan (ruang kanonik, E) harus melayang di atas dinding kaca (y > 5,3) dan tepat di atas lantai kandang LAIN.
// Hasil: { ok, j (indeks kandang tujuan), x, z (lokal kandang k), y }. Keterbukaan kandang j dicek terpisah (OPEN.n).
function tunnelDropInfo(p, k, base) {
  const E = base[base.length - 1], [a, b] = rotXZ(E[0], E[2], p.rot), lx = p.x + a, lz = p.z + b
  const C = cageCenter(k), wx = C.x + lx, wz = C.z + lz, j = cageAt(wx, wz), Cj = cageCenter(j)
  const inside = Math.abs(wx - Cj.x) <= CAGE_W / 2 - 1.2 && Math.abs(wz - Cj.z) <= CAGE_D / 2 - 1.2 // sisakan 1,2 unit dari kaca agar ada lantai kosong untuk mendarat
  return { ok: j !== k && inside && E[1] > TUN_AIR_Y, j, x: lx, z: lz, y: E[1] }
}
// ---- Tempel ke kaca kandang lain: ujung terowongan (di luar kandang, mana pun sisinya) disambung lengkung Hermite ke dinding kaca kandang j.
// Dinding: n = normal KELUAR kandang. Ujung harus berada di luar dinding itu, di depan bidangnya, menghadap dinding, dan tidak terlalu tinggi.
const CAGE_WALLS = [{ id: 'E', n: [1, 0] }, { id: 'W', n: [-1, 0] }, { id: 'S', n: [0, 1] }, { id: 'N', n: [0, -1] }]
const WALL_SIDE = { E: 'kanan', W: 'kiri', S: 'depan', N: 'belakang' }
const dockWhyMsg = (d) => (d && d.why === 'high' ? `Ujung terowongan terlalu tinggi untuk menempel ke kaca (maks. ${TUN_DOCK_YMAX}). Turunkan dengan ⬇️ Turunan.`
  : d && d.why === 'near' ? 'Ujung terowongan terlalu dekat dinding untuk menurun ke titik tempel. Mundurkan terowongan sedikit atau turunkan ujungnya (⬇️).'
  : d && d.why === 'angle' ? 'Ujung terowongan belum menghadap dinding kaca kandang lain. Belokkan potongan atau putar terowongan di Mode Edit.'
  : `Ujung terowongan belum dekat dinding kaca kandang lain (maks. ${TUN_DOCK_MAXD} unit dari dinding, di luar kandang).`)
function tunnelDockInfo(p, k, base) {
  const n = base.length, E = base[n - 1], Ep = base[n - 2]
  const [a, b] = rotXZ(E[0], E[2], p.rot), C = cageCenter(k), wx = C.x + p.x + a, wz = C.z + p.z + b
  let [ha, hb] = rotXZ(E[0] - Ep[0], E[2] - Ep[2], p.rot); const hl = Math.hypot(ha, hb) || 1; ha /= hl; hb /= hl
  const lx = p.x + a, lz = p.z + b
  const ym = Math.min(E[1], TUN_DOCK_YMAX), fall = E[1] - ym // ujung lebih tinggi dari kaca diturunkan mulus ke titik tempel (butuh jarak datar >= 0,3 x turunan)
  let best = null, near = false, tooClose = false
  for (let j = 0; j < CAGE_POS.length; j++) {
    if (j === k) continue
    const Cj = cageCenter(j)
    for (const w of CAGE_WALLS) {
      const nx = w.n[0], nz = w.n[1]
      const plane = nx ? Cj.x + nx * (CAGE_W / 2) : Cj.z + nz * (CAGE_D / 2)
      const sd = nx ? (wx - plane) * nx : (wz - plane) * nz // jarak ke luar bidang dinding (+ = di luar kandang j)
      const lat = nx ? wz - Cj.z : wx - Cj.x, half = (nx ? CAGE_D : CAGE_W) / 2 - 0.9
      if (sd < 0 || sd > TUN_DOCK_MAXD || Math.abs(lat) > half) continue
      near = true
      const cos = -(ha * nx + hb * nz) // arah ujung menuju dinding
      if (cos <= TUN_DOCK_COS) continue
      if (sd < 0.3 * fall) { tooClose = true; continue }
      if (!best || sd < best.s) best = { j, wall: w.id, s: sd, nin: [-nx, -nz], my: ym, mx: nx ? plane + nx * 0.03 : wx, mz: nx ? wz : plane + nz * 0.03 }
    }
  }
  if (!best) return { ok: false, why: tooClose ? 'near' : near ? 'angle' : 'far', j: -1, x: lx, z: lz, y: E[1] }
  return { ok: true, ...best, x: lx, z: lz, y: E[1] }
}
// Titik kontrol lengkung Hermite dari ujung E (arah h) ke titik M (arah masuk d), ruang kanonik; ketinggian beralih dari E[1] ke yEnd
function hermiteOut(E, hx, hz, M, d, yEnd) {
  const dist = Math.hypot(M[0] - E[0], M[1] - E[2]), NC = Math.max(3, Math.ceil(dist / TUN_EXT_STEP)), out = []
  for (let i = 1; i <= NC; i++) {
    const u = i / NC, u2 = u * u, u3 = u2 * u
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2
    out.push([h00 * E[0] + h10 * hx * dist + h01 * M[0] + h11 * d[0] * dist, E[1] + (yEnd - E[1]) * h01, h00 * E[2] + h10 * hz * dist + h01 * M[1] + h11 * d[1] * dist])
  }
  return out
}
// Sumbu terowongan lengkap: titik dasar + perpanjangan + (bila p.conn) lengkung Hermite otomatis ke mulut lubang kaca.
// Syarat sambungan dilonggarkan: ujung harus di ketinggian lantai (y <= 1,0) dan berjarak 0,2–8 unit dari mulut. Sudut tidak lagi menolak; lengkungnya menyesuaikan.
// (Syarat "lubang sudah dibeli" dicek saat membeli di tryConnectTunnel; di sini hanya geometri supaya save lama tidak putus saat dimuat.)
// Satu lengan terowongan (jalur utama atau cabang) dengan titik dasar `base`: tambahkan ujung sesuai f = { conn, drop, dock } (saling eksklusif)
function armFull(p, k, base, f) {
  const drop = f.drop && !f.conn ? tunnelDropInfo(p, k, base) : null
  const n = base.length, E = base[n - 1]
  let hx = E[0] - base[n - 2][0], hz = E[2] - base[n - 2][2]; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl
  if (!f.conn) {
    const dock = f.dock && !f.drop ? tunnelDockInfo(p, k, base) : null
    if (dock && dock.ok) { // tempel ke kaca: lengkung otomatis dari ujung ke dinding
      const inv = (4 - (p.rot & 3)) & 3, C = cageCenter(k)
      const M = rotXZ(dock.mx - C.x - p.x, dock.mz - C.z - p.z, inv), d = rotXZ(dock.nin[0], dock.nin[1], inv)
      return { ctrl: [...base, ...hermiteOut(E, hx, hz, M, d, dock.my)], conn: null, drop: null, dock }
    }
    return { ctrl: base, conn: null, drop, dock }
  }
  const mo = bridgeMouth(f.conn, k)
  if (!mo) return { ctrl: base, conn: { id: f.conn, ok: false, why: 'foreign' }, drop: null, dock: null }
  const inv = (4 - (p.rot & 3)) & 3
  const M = rotXZ(mo.m[0] - p.x, mo.m[1] - p.z, inv)            // mulut, ruang kanonik terowongan
  const d = rotXZ(-mo.n[0], -mo.n[1], inv)                        // arah masuk ke lubang (menuju kaca)
  const dx = M[0] - E[0], dz = M[1] - E[2], dist = Math.hypot(dx, dz)
  const why = E[1] > TUN_FLOOR_END_Y ? 'high' : dist < TUN_CONN_MIN ? 'near' : dist > TUN_CONN_MAX ? 'far' : null
  if (why) return { ctrl: base, conn: { id: f.conn, ok: false, why, dist }, drop: null, dock: null }
  return { ctrl: [...base, ...hermiteOut(E, hx, hz, M, d, TUN_Y)], conn: { id: f.conn, ok: true, dist }, drop: null, dock: null }
}
// Terowongan lengkap: jalur utama + (bila ada simpangan T) cabang. Hasil = lengan utama { ctrl, conn, drop, dock } + `branch` (lengan yang sama atau null).
function tunnelFull(p, k) {
  const main = armFull(p, k, tunnelCtrl(p.ext || []), p)
  let branch = null
  if (p.br) { const bb = branchCtrl(p); if (bb) branch = armFull(p, k, bb, p.br) }
  return { ...main, branch }
}
// ---- Botol minum: pivot = pusat botol di dinding, pipa menghadap +Z (ke dalam kandang)
const BOT = { y0: 1.28, H: 1.77, R: 0.3, spoutY: 0.58, spoutZ: 0.45, clampZ: -0.35 }
const NOZZLE_R = 0.075
const NOZZLE_Z = BOT.spoutZ + NOZZLE_R // ujung bola logam pipa sedot (z kanonik)
const GAP_MIN = 0.18, GAP_MAX = 0.22   // jarak titik berhenti hamster ke ujung bola pipa
const WALLS = ['back', 'right', 'front', 'left']
const WALL_NAMES = { back: 'Belakang', right: 'Kanan', front: 'Depan', left: 'Kiri' }
const bottleRange = (wall) => (wall === 'left' || wall === 'right' ? CAGE_D / 2 - 0.8 : CAGE_W / 2 - 0.8) // 4,2 (dinding kiri/kanan) / 6,7 (depan/belakang)
const bottleFrame = (b) => {
  const s = b.s, ox = CAGE_W / 2 - 0.4, oz = CAGE_D / 2 - 0.4
  if (b.wall === 'right') return { x: ox, z: s, rot: 3 }
  if (b.wall === 'front') return { x: s, z: oz, rot: 2 }
  if (b.wall === 'left') return { x: -ox, z: s, rot: 1 }
  return { x: s, z: -oz, rot: 0 }
}
const PROP_TYPES = ['slide', 'wheel', 'tunnel', 'bottle', 'trampoline']
const PROP_NAMES = { slide: 'Perosotan', wheel: 'Roda Lari', tunnel: 'Terowongan Lantai', bottle: 'Botol Minum', trampoline: 'Trampolin' }
const PROP_ICONS = { slide: '🎢', wheel: '🎡', tunnel: '🚇', bottle: '🚰', trampoline: '🤸', bridge: '🕳️' }
const DEFAULT_PROP = {
  slide: () => ({ x: -(FACE_X - 0.8), z: -1.1625, rot: 0, flush: true }), // rapat kaca kiri (platform selebar 0,8 dari pivot)
  wheel: () => ({ x: 4.0, z: -0.7, rot: 0 }),
  tunnel: () => ({ x: TUN_PIV.x, z: TUN_PIV.z, rot: 0, ext: [], conn: null, drop: false, dock: false, br: null }),
  bottle: () => ({ wall: 'back', s: 2.4, gap: 0.2 }),
  trampoline: () => ({ x: -3.5, z: 3.3, rot: 0 }), // area terbuka di depan spiral perosotan & di kiri terowongan (digeser dari z 2,5 yang kini bertumpuk dengan spiral)
}
const defaultCageLayout = () => Object.fromEntries(PROP_TYPES.map((t) => [t, DEFAULT_PROP[t]()]))
// Lubang/jembatan antarkandang: t = posisi geser sepanjang sekat kaca (h: koordinat Z, v: koordinat X, lokal kandang)
const BRIDGE_SPEC = [
  { id: '0-1', a: 0, b: 1, o: 'h', t0: -3.0 },  // default digeser ke belakang: tidak menabrak tangga yang rapat ke kaca kiri
  { id: '0-2', a: 0, b: 2, o: 'v', t0: -3.5 },
  { id: '1-3', a: 1, b: 3, o: 'v', t0: 4.5 },
  { id: '2-3', a: 2, b: 3, o: 'h', t0: -3.35 },
]
const bridgeRange = (o) => (o === 'h' ? CAGE_D / 2 - 0.65 : CAGE_W / 2 - 0.7) // 4,35 / 6,8
const BR_LX = CAGE_W / 2 - 0.5, BR_LZ = CAGE_D / 2 - 0.5 // jarak mulut lubang dari pusat kandang (0,5 di dalam kaca): horizontal ±8,5, vertikal ±5,5
const bridgeLocal = (sp, t) => (sp.o === 'h'
  ? { la: [BR_LX, t], lb: [-BR_LX, t], na: [-1, 0], nb: [1, 0] }   // na/nb = normal ke DALAM kandang a / b
  : { la: [t, -BR_LZ], lb: [t, BR_LZ], na: [0, 1], nb: [0, -1] })
const mkBridge = (sp, t) => {
  const g = bridgeLocal(sp, t), Ca = CAGE_POS[sp.a], Cb = CAGE_POS[sp.b]
  const A = V(Ca[0] + g.la[0], GY, Ca[1] + g.la[1]), B = V(Cb[0] + g.lb[0], GY, Cb[1] + g.lb[1])
  const M = A.clone().lerp(B, 0.5)
  return {
    id: sp.id, a: sp.a, b: sp.b, o: sp.o, t0: sp.t0, t, ...g, A, B,
    axis: catmull([A, M, B].map((p) => V(p.x, 0.66, p.z))), // sumbu tabung visual
    fwd: catmull([A, M, B]), back: catmull([B, M, A]),     // jalur kaki hamster a->b dan b->a
  }
}
// Objek jembatan tetap SAMA (identitas stabil); geometri visual dasar (axis0) tetap di posisi default, digeser rigid saat t berubah
const BRIDGES = BRIDGE_SPEC.map((sp) => { const b = mkBridge(sp, sp.t0); b.axis0 = b.axis; return b })
const refreshBridge = (br, t) => { const sp = BRIDGE_SPEC.find((s) => s.id === br.id); const a0 = br.axis0; Object.assign(br, mkBridge(sp, t)); br.axis0 = a0 }
// Hanya terowongan yang sudah DIBELI (`ub` = unlockedBridges) dan kedua kandangnya terbuka yang dianggap ada
const bridgesOpen = (n, ub = []) => BRIDGES.filter((b) => b.a < n && b.b < n && ub.includes(b.id))
// Jembatan dari kandang k menuju kandang j: { mouth (titik masuk di kandang k), curve }
const bridgeTo = (k, j) => {
  const br = BRIDGES.find((b) => (b.a === k && b.b === j) || (b.a === j && b.b === k))
  if (!br) return null
  return br.a === k ? { mouth: br.A, curve: br.fwd } : { mouth: br.B, curve: br.back }
}
const neighborsOf = (k, n, ub) => bridgesOpen(n, ub).filter((b) => b.a === k || b.b === k).map((b) => (b.a === k ? b.b : b.a))

/* ----------------- State tata letak (mutable, di luar React) ----------------- */
const LAYOUT_KEY = 'hamster-tycoon-layout-v1'
const LAYOUT = { cages: [], bridges: {}, cv: CAGE_POS.map(() => 0), ver: 0 } // cv = versi per kandang, ver = versi global
const DER = CAGE_POS.map(() => null) // hasil turunan per kandang: collider, kurva, titik kunci (dihitung ulang tiap perubahan)
const VAL = CAGE_POS.map(() => null) // cache validasi
// Lubang penghubung yang sudah DIBELI (diisi <App> tiap render). Hanya lubang terbuka yang ikut divalidasi di Mode Edit.
const OPEN = { n: CAGE_MAX, ub: [], sig: '' }
function syncOpenBridges(n, ub) {
  const sig = `${n}|${[...ub].sort().join(',')}`
  if (sig === OPEN.sig) return
  OPEN.n = n; OPEN.ub = ub; OPEN.sig = sig
  VAL.fill(null) // hasil validasi lama tidak berlaku lagi
}
const bridgeIsOpen = (id) => bridgesOpen(OPEN.n, OPEN.ub).some((b) => b.id === id)
// Trampolin sudah dibeli? (diisi <App> tiap render lewat syncTrampoline). Selama false, trampolin TIDAK punya collider, titik kunci,
// maupun validasi, sehingga tidak memengaruhi tata letak / gerak hamster sebelum dibeli.
const TRAMP = { on: false, lv: 1 } // lv = level trampolin (>= 4 -> bentuk kembar angka 8, collider & titik kunci ikut berubah)
const EDITSTATE = { on: false, sel: null }
const layoutSubs = new Set()
const emitLayout = () => layoutSubs.forEach((f) => f())
const subscribeLayout = (f) => { layoutSubs.add(f); return () => layoutSubs.delete(f) }
const useLayoutVer = () => useSyncExternalStore(subscribeLayout, () => LAYOUT.ver)

const numOr = (v, d, lo, hi) => (Number.isFinite(v) ? clampN(v, lo, hi) : d)
function normProp(type, p) {
  const d = DEFAULT_PROP[type](), q = p && typeof p === 'object' ? p : {}
  if (type === 'bottle') {
    const wall = WALLS.includes(q.wall) ? q.wall : d.wall
    return { wall, s: r2(numOr(q.s, d.s, -bottleRange(wall), bottleRange(wall))), gap: r2(numOr(q.gap, d.gap, GAP_MIN, GAP_MAX)) }
  }
  const o = { x: r2(numOr(q.x, d.x, -CAGE_W / 2 - 2, CAGE_W / 2 + 2)), z: r2(numOr(q.z, d.z, -CAGE_D / 2 - 2, CAGE_D / 2 + 2)), rot: (((Math.round(numOr(q.rot, 0, -1e3, 1e3)) % 4) + 4) % 4) }
  if (type === 'slide') o.flush = q.flush === undefined ? d.flush : !!q.flush
  if (type === 'trampoline') o.rot = 0 // lingkaran: rotasi tidak berarti
  if (type === 'tunnel') {
    let seenJ = false // maksimal 1 simpangan T per terowongan
    o.ext = Array.isArray(q.ext) ? q.ext.filter((c) => { if (!TUN_EXT_MOD[c]) return false; if (isJn(c)) { if (seenJ) return false; seenJ = true } return true }).slice(0, TUN_EXT_MAX) : []
    o.conn = BRIDGE_SPEC.some((b) => b.id === q.conn) ? q.conn : null // ID lubang kaca yang disambung ujung terowongan, atau null
    o.drop = !o.conn && q.drop === true // ujung jatuhan ke kandang sebelah (tidak bisa bersama sambungan lubang kaca)
    o.dock = !o.conn && !o.drop && q.dock === true // ujung ditempel ke dinding kaca kandang lain
    if (hasJunction(o.ext)) { // cabang dari simpangan T: potongan sendiri (tanpa simpangan lagi) + ujungnya sendiri
      const b = q.br && typeof q.br === 'object' ? q.br : {}
      const bc = BRIDGE_SPEC.some((x) => x.id === b.conn) && b.conn !== o.conn ? b.conn : null
      const bd = !bc && b.drop === true
      o.br = { ext: Array.isArray(b.ext) ? b.ext.filter((c) => TUN_EXT_MOD[c] && !isJn(c)).slice(0, TUN_BR_MAX) : [], conn: bc, drop: bd, dock: !bc && !bd && b.dock === true }
    } else o.br = null
  }
  return o
}

// ---- Perosotan rapat kaca
function slideBox(p) {
  const pts = [[SL_BOX.x0, SL_BOX.z0], [SL_BOX.x1, SL_BOX.z0], [SL_BOX.x0, SL_BOX.z1], [SL_BOX.x1, SL_BOX.z1]].map(([x, z]) => { const [a, b] = rotXZ(x, z, p.rot); return [p.x + a, p.z + b] })
  const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}
const slideDmin = (p) => { const b = slideBox(p); return Math.min(b.x0 + FACE_X, FACE_X - b.x1, b.z0 + FACE_Z, FACE_Z - b.z1) }
function snapSlide(p) { // geser ke dinding kaca terdekat sampai menempel rapat (flush) di permukaan dalam kaca
  const b = slideBox(p), d = [b.x0 + FACE_X, FACE_X - b.x1, b.z0 + FACE_Z, FACE_Z - b.z1], m = Math.min(...d)
  if (m === d[0]) p.x += -FACE_X - b.x0
  else if (m === d[1]) p.x += FACE_X - b.x1
  else if (m === d[2]) p.z += -FACE_Z - b.z0
  else p.z += FACE_Z - b.z1
  p.x = r2(p.x); p.z = r2(p.z)
  return p
}
function flushPolicy(n, o) {
  if (!n.flush) return n
  if (o.away) { n.flush = false; return n } // digeser menjauhi kaca: tempel rapat dimatikan
  if (o.magnet != null) { if (slideDmin(n) <= o.magnet) snapSlide(n); else n.flush = false } // drag: magnet dekat kaca
  else snapSlide(n)
  return n
}

/* ----------------- Turunan tata letak: collider, kurva, titik kunci ----------------- */
// Shape: kotak { box, x0,x1,z0,z1 } atau kapsul { ax,az,bx,bz,r }; g = pemilik; hard = collider hamster (selainnya hanya jejak visual)
function deriveCage(k) {
  const L = LAYOUT.cages[k], C = cageCenter(k)
  const shapes = [], disp = [], keys = []
  const D = { k, shapes, disp, keys, obst: null }
  const mkT = (p) => (cx, cz) => { const [a, b] = rotXZ(cx, cz, p.rot); return [p.x + a, p.z + b] }
  const W3 = (T, cx, y, cz) => { const [x, z] = T(cx, cz); return V(C.x + x, y, C.z + z) }
  const box = (g, b, hard = true, extra = {}) => shapes.push({ g, hard, box: true, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, ...extra })
  const cap = (g, a, b, r, hard = true, extra = {}) => shapes.push({ g, hard, ax: a[0], az: a[1], bx: b[0], bz: b[1], r, ...extra })
  const key = (g, label, x, z, skip, obst, wall) => keys.push({ g, label, x, z, skip, obst, wall })
  // ---- Perosotan + tangga
  {
    const p = L.slide, T = mkT(p), bb = slideBox(p), ex = { ...bb }
    if (ex.x0 + CAGE_W / 2 < 0.12) ex.x0 = -CAGE_W / 2 // collider menyatu dengan kaca bila selisihnya < 0,12 (tidak ada celah selip)
    if (CAGE_W / 2 - ex.x1 < 0.12) ex.x1 = CAGE_W / 2
    if (ex.z0 + CAGE_D / 2 < 0.12) ex.z0 = -CAGE_D / 2
    if (CAGE_D / 2 - ex.z1 < 0.12) ex.z1 = CAGE_D / 2
    box('slide', ex)
    disp.push({ g: 'slide', box: true, ...bb })
    SL_SEGS.forEach((sg) => {
      const a = T(...sg.a), b = T(...sg.b)
      // jejak visual tabung. Potongan tinggi (`over`) = `overhead`: tidak memblokir lantai di bawahnya, jadi boleh melintas di atas roda/terowongan;
      // tetap harus di dalam dinding kaca dan tidak menembus botol minum di dinding / trampolin. Potongan rendah memblokir lantai; mulut keluar terbuka.
      if (sg.over) cap('slide', a, b, 0.55, false, sg.hi ? { overhead: true, hi: true } : { overhead: true })
      else cap('slide', a, b, 0.55, !sg.mouth)
      disp.push({ g: 'slide', ax: a[0], az: a[1], bx: b[0], bz: b[1], r: 0.55 })
    })
    SL_POSTS.forEach((ps) => { const q = T(ps.x, ps.z); cap('slide', q, q, ps.r + 0.03) }) // tiang tengah spiral & tiang penyangga (collider titik kecil)
    D.CLIMB = catmull(SL_CLIMB_C.map(([x, y, z]) => W3(T, x, y, z)))
    D.SLIDE = catmull(SL_AXIS_C.map(([x, y, z]) => W3(T, x, y - 0.42, z)))
    const base = T(0, SL_CLIMB_C[0][2]); key('slide', 'Dasar tangga perosotan', base[0], base[1], 'slide', HR, HR + 0.3)
    const eP = SL_PTS[SL_PTS.length - 1], eQ = SL_PTS[SL_PTS.length - 2] // mulut = ujung tabung, arah keluar = arah potongan terakhir
    const m = T(eP.x, eP.z), dd = rotXZ(eP.x - eQ.x, eP.z - eQ.z, p.rot), dl = Math.hypot(dd[0], dd[1]) || 1
    key('slide', 'Mulut keluar perosotan', m[0], m[1], 'slide', HR, HR + 0.05)
    key('slide', 'Area depan mulut perosotan', m[0] + (dd[0] / dl) * 0.8, m[1] + (dd[1] / dl) * 0.8, null, HR, HR + 0.05)
    D.slideBase = { x: C.x + base[0], z: C.z + base[1] }
  }
  // ---- Roda lari
  {
    const p = L.wheel, T = mkT(p), c1 = T(WHL.x0, -WHL.R), c2 = T(WHL.x1, WHL.R)
    const bb = { x0: Math.min(c1[0], c2[0]), x1: Math.max(c1[0], c2[0]), z0: Math.min(c1[1], c2[1]), z1: Math.max(c1[1], c2[1]) }
    box('wheel', bb); disp.push({ g: 'wheel', box: true, ...bb })
    const i1 = T(-1.4, 0), i2 = T(-1.5, 0.8)
    D.wheel = { x: C.x + p.x, z: C.z + p.z, yaw: (p.rot * Math.PI) / 2, inL: { x: i1[0], z: i1[1] }, outL: { x: i2[0], z: i2[1] } }
    key('wheel', 'Pendekat roda', i1[0], i1[1], null, HR, HR + 0.07)
    key('wheel', 'Keluar roda', i2[0], i2[1], null, HR, HR + 0.07)
  }
  // ---- Trampolin (hanya bila sudah dibeli): collider lingkaran + titik pendekat (-Z) & keluar (+Z) yang harus bebas halangan
  // Lv. 4+: dua kapsul collider (satu per matras) + dua pasang titik pendekat/keluar (pads[0], pads[1]); Lv. 1–3: satu matras di pusat.
  if (TRAMP.on) {
    const p = L.trampoline, T = mkT(p), offs = trampPadX(TRAMP.lv), pads = []
    offs.forEach((ox, s) => {
      const c = T(ox, 0)
      cap('trampoline', c, c, TRP.R)
      disp.push({ g: 'trampoline', ax: c[0], az: c[1], bx: c[0], bz: c[1], r: TRP.R })
      const i1 = T(ox, -TRP.APP), i2 = T(ox, TRP.APP), tag = offs.length > 1 ? ` ${s + 1}` : ''
      pads.push({ x: C.x + c[0], z: C.z + c[1], inL: { x: i1[0], z: i1[1] }, outL: { x: i2[0], z: i2[1] } }) // x,z = pusat matras (dunia); inL/outL = lokal kandang
      key('trampoline', `Pendekat trampolin${tag}`, i1[0], i1[1], null, HR, HR + 0.07)
      key('trampoline', `Keluar trampolin${tag}`, i2[0], i2[1], null, HR, HR + 0.07)
    })
    D.trampoline = { x: C.x + p.x, z: C.z + p.z, inL: pads[0].inL, outL: pads[0].outL, pads } // x,z = pusat rakitan; inL/outL = pad pertama (kompatibel kode lama)
  }
  // ---- Terowongan lantai (+ potongan perpanjangan, simpangan T dengan cabang, sambungan lubang kaca / jatuhan / tempelan kaca)
  {
    const p = L.tunnel, T = mkT(p)
    const full = tunnelFull(p, k)
    // Satu lengan (jalur utama / cabang) -> bentuk tabung (cap) + jalur telapak hamster
    const buildArm = (A, isBr, connId) => {
      const { ctrl, conn, drop, dock } = A
      const extended = isBr || ctrl.length > TUN_BASE_CTRL.length
      const cv = extended ? catmull(ctrl.map(([x, y, z]) => V(x, y, z))) : TUN_AXIS_C
      const len = cv.getLength(), N = extended ? Math.max(12, Math.ceil(len / 0.45)) : 12
      const at = (u) => (extended ? cv.getPointAt(u) : cv.getPoint(u)) // tanpa perpanjangan: perilaku lama persis
      const qs = Array.from({ length: N + 1 }, (_, i) => at(i / N))
      const pts = qs.map((q) => T(q.x, q.z))
      const mo = conn && conn.ok ? bridgeMouth(connId, k) : null
      const gConn = mo ? `bridge:${connId}` : null
      const dm = dock && dock.ok ? [dock.mx - C.x, dock.mz - C.z] : null // mulut tempelan di kaca (lokal kandang)
      for (let i = 0; i < N; i++) {
        const ym = (qs[i].y + qs[i + 1].y) / 2
        const oh = ym > TUN_OH_Y // bagian tanjakan di udara: tidak memblokir lantai, tetap harus di dalam kandang
        const hi = ym > TUN_AIR_Y // melayang di atas dinding kaca: boleh melewati batas kandang (menuju kandang tetangga)
        // potongan di dekat mulut lubang kaca menyatu dengan lubang itu: boleh menyentuh kaca & tidak dianggap bertabrakan dengannya
        const near = mo && Math.min(Math.hypot(pts[i][0] - mo.m[0], pts[i][1] - mo.m[1]), Math.hypot(pts[i + 1][0] - mo.m[0], pts[i + 1][1] - mo.m[1])) < 1.3
        cap('tunnel', pts[i], pts[i + 1], 0.62, !oh, { s: (i * len) / N, arm: isBr ? 'b' : 'm', ay: qs[i].y, by: qs[i + 1].y, ...(oh ? { overhead: true } : null), ...(ym > TUN_HIGH_Y ? { high: true } : null), ...(hi ? { noBounds: true } : null), ...(dm && Math.min(Math.hypot(pts[i][0] - dm[0], pts[i][1] - dm[1]), Math.hypot(pts[i + 1][0] - dm[0], pts[i + 1][1] - dm[1])) < 1.3 ? { dockJ: dock.j } : null), ...(near ? { conn: gConn, noBounds: true } : null) })
      }
      for (let j = 0; j < N; j += 3) { const e = Math.min(N, j + 3); disp.push({ g: 'tunnel', ax: pts[j][0], az: pts[j][1], bx: pts[e][0], bz: pts[e][1], r: 0.62 }) }
      const wp = ctrl.map(([x, y, z]) => W3(T, x, y - (TUN_Y - GY), z)) // telapak hamster mengikuti tinggi sumbu
      const endY = ctrl[ctrl.length - 1][1]
      return { ctrl, conn, drop, dock, cv, N, pts, wp, endY, len }
    }
    const M = buildArm(full, false, p.conn)
    const { ctrl, conn, drop, dock, N, pts, wp } = M
    D.TUN_F = catmull(wp)
    D.TUN_B = catmull(wp.slice().reverse())
    D.tunConn = conn ? { id: p.conn, ok: conn.ok, x: pts[N][0], z: pts[N][1] } : null
    D.tunDrop = drop ? { ...drop, x: pts[N][0], z: pts[N][1] } : null
    D.tunDock = dock ? { ...dock, x: dock.ok ? pts[N][0] : dock.x, z: dock.ok ? pts[N][1] : dock.z } : null
    D.tunEnd = { y: M.endY, low: M.endY <= TUN_FLOOR_END_Y }
    // Simpangan T + cabang
    D.tunJ = null; D.tunBr = null
    const J = tunnelJunction(p.ext || [])
    if (J && full.branch) {
      let acc = 0, tot = 0
      for (let i = 1; i < ctrl.length; i++) { const d3 = Math.hypot(ctrl[i][0] - ctrl[i - 1][0], ctrl[i][1] - ctrl[i - 1][1], ctrl[i][2] - ctrl[i - 1][2]); tot += d3; if (i <= J.idx) acc += d3 }
      const jl = T(J.pos[0], J.pos[2])
      D.tunJ = { idx: J.idx, side: J.side, s: (acc / (tot || 1)) * M.len, x: jl[0], z: jl[1] } // s = panjang lintasan dari mulut A sampai simpangan
      D.TUN_PRE = catmull(wp.slice(0, J.idx + 1))
      D.TUN_PRE_B = catmull(wp.slice(0, J.idx + 1).reverse())
      D.TUN_POST = catmull(wp.slice(J.idx))
      const B = buildArm(full.branch, true, p.br.conn)
      D.TUNB_F = catmull(B.wp)
      D.TUNB_B = catmull(B.wp.slice().reverse())
      D.tunBr = {
        conn: B.conn ? { id: p.br.conn, ok: B.conn.ok, x: B.pts[B.N][0], z: B.pts[B.N][1] } : null,
        drop: B.drop ? { ...B.drop, x: B.pts[B.N][0], z: B.pts[B.N][1] } : null,
        dock: B.dock ? { ...B.dock, x: B.dock.ok ? B.pts[B.N][0] : B.dock.x, z: B.dock.ok ? B.pts[B.N][1] : B.dock.z } : null,
        low: B.endY <= TUN_FLOOR_END_Y,
      }
    }
    const nrm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l] }
    const st = M.cv.getTangentAt(0), en = M.cv.getTangentAt(1)
    const sd = nrm(rotXZ(st.x, st.z, p.rot)), ed = nrm(rotXZ(en.x, en.z, p.rot))
    key('tunnel', 'Mulut terowongan lantai (A)', pts[0][0] - sd[0] * 1.1, pts[0][1] - sd[1] * 1.1, null, HR, HR + 0.07)
    if (!(conn && conn.ok) && !drop && !dock && D.tunEnd.low) key('tunnel', 'Mulut terowongan lantai (B)', pts[N][0] + ed[0] * 1.1, pts[N][1] + ed[1] * 1.1, null, HR, HR + 0.07)
  }
  // ---- Botol minum (menempel di dinding kaca)
  {
    const b = L.bottle, f = bottleFrame(b)
    const T = (cx, cz) => { const [a, c2] = rotXZ(cx, cz, f.rot); return [f.x + a, f.z + c2] }
    cap('bottle', T(0, -0.05), T(0, -0.05), 0.45, true, { noBounds: true })
    const tip = T(0, NOZZLE_Z), stand = T(0, NOZZLE_Z + b.gap), fa = rotXZ(0, 1, f.rot)
    // Titik berhenti = `gap` (0,18–0,22) di depan ujung bola pipa, hamster menghadap ke pipa
    D.bottle = { f, tip: { x: tip[0], z: tip[1] }, stand: { x: stand[0], z: stand[1] }, yaw: Math.atan2(-fa[0], -fa[1]), gap: b.gap }
    key('bottle', 'Titik minum hamster', stand[0], stand[1], 'bottle', HR, HR + 0.3)
  }
  // ---- Mulut lubang penghubung yang menempel di kandang ini
  BRIDGES.forEach((br) => {
    ;[['a', 'la', 'na'], ['b', 'lb', 'nb']].forEach(([cg, lm, nm]) => {
      if (br[cg] !== k) return
      const m = br[lm], n = br[nm], g = `bridge:${br.id}`
      cap(g, [m[0] - n[0] * 0.5, m[1] - n[1] * 0.5], m, 0.62, false, { noBounds: true })
      const sk = D.tunConn && D.tunConn.ok && D.tunConn.id === br.id ? 'tunnel' : null // lubang yang disambung terowongan: terowongan itu bukan penghalang
      key(g, `Mulut lubang ${br.a + 1}↔${br.b + 1}`, m[0], m[1], sk, HR, HR + 0.1)
      key(g, `Area depan lubang ${br.a + 1}↔${br.b + 1}`, m[0] + n[0], m[1] + n[1], sk, HR, HR + 0.1)
    })
  })
  D.obst = shapes.filter((s) => s.hard)
  return D
}
const rebuildCage = (k) => { DER[k] = deriveCage(k); VAL[k] = null }

/* --------------------------- Persistensi --------------------------- */
function saveLayoutNow() {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ v: 1, cages: LAYOUT.cages, bridges: LAYOUT.bridges })) } catch (e) { /* penyimpanan penuh/ditolak */ }
}
let layoutSaveT = null
const scheduleLayoutSave = () => { clearTimeout(layoutSaveT); layoutSaveT = setTimeout(saveLayoutNow, 300) }
const touchCages = (ks) => {
  ks.forEach((k) => { rebuildCage(k); LAYOUT.cv[k]++ })
  LAYOUT.ver++; emitLayout(); scheduleLayoutSave()
}

/* ------------------- Fungsi geometri umum (per kandang k) ------------------- */
const COL = { x: 0, z: 0, nx: 0, nz: 0, hit: false }
// Dorong titik lokal (lx,lz) keluar dari halangan & dinding kandang k. Hasil di COL (x,z = posisi baru; nx,nz = normal gabungan).
function collide(lx, lz, skip, k = 0) {
  const OB = DER[k].obst
  let x = lx, z = lz, nx = 0, nz = 0, hit = false
  for (let it = 0; it < 3; it++) {
    let moved = false
    for (const o of OB) {
      if (o.g === skip) continue
      let ex, ez, pen
      if (o.box) {
        const cx = Math.min(Math.max(x, o.x0), o.x1), cz = Math.min(Math.max(z, o.z0), o.z1)
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz)
        if (d >= HR) continue
        if (d > 1e-5) { ex = dx / d; ez = dz / d; pen = HR - d }
        else { // titik di dalam box: keluar lewat sisi terdekat
          const l = x - o.x0, r = o.x1 - x, t = z - o.z0, b = o.z1 - z, m = Math.min(l, r, t, b)
          if (m === l) { ex = -1; ez = 0; pen = l + HR } else if (m === r) { ex = 1; ez = 0; pen = r + HR }
          else if (m === t) { ex = 0; ez = -1; pen = t + HR } else { ex = 0; ez = 1; pen = b + HR }
        }
      } else {
        const sx = o.bx - o.ax, sz = o.bz - o.az, L2 = sx * sx + sz * sz
        const t = L2 > 0 ? Math.min(1, Math.max(0, ((x - o.ax) * sx + (z - o.az) * sz) / L2)) : 0
        const dx = x - (o.ax + sx * t), dz = z - (o.az + sz * t), d = Math.hypot(dx, dz), rad = o.r + HR
        if (d >= rad) continue
        if (d > 1e-5) { ex = dx / d; ez = dz / d } else { const m = Math.hypot(x, z) || 1; ex = x / m || 0; ez = z / m || 1 }
        pen = rad - d
      }
      x += ex * pen; z += ez * pen; nx += ex; nz += ez; hit = true; moved = true
    }
    if (!moved) break
  }
  x = Math.min(WALL_X, Math.max(-WALL_X, x))
  z = Math.min(WALL_Z, Math.max(-WALL_Z, z))
  COL.x = x; COL.z = z; COL.nx = nx; COL.nz = nz; COL.hit = hit
  return COL
}

/* ------- Validasi titik tujuan: di luar collider, jauh dari dinding ------- */
const WP_OBST = HR + 0.15 // titik tujuan harus >= radius badan + 0,15 dari permukaan collider apa pun
const WP_WALL = SAFE_GAP  // ... dan >= 2,5 × HR dari dinding
// Jarak bertanda ke permukaan shape (negatif = di dalam)
function sdShape(o, x, z) {
  if (o.box) {
    const cx = Math.min(Math.max(x, o.x0), o.x1), cz = Math.min(Math.max(z, o.z0), o.z1)
    const d = Math.hypot(x - cx, z - cz)
    return d === 0 ? -Math.min(x - o.x0, o.x1 - x, z - o.z0, o.z1 - z) : d
  }
  const sx = o.bx - o.ax, sz = o.bz - o.az, L2 = sx * sx + sz * sz
  const t = L2 > 0 ? Math.min(1, Math.max(0, ((x - o.ax) * sx + (z - o.az) * sz) / L2)) : 0
  return Math.hypot(x - (o.ax + sx * t), z - (o.az + sz * t)) - o.r
}
const NEAR = { d: Infinity, g: null }
function obstNear(x, z, skip, k = 0) {
  let m = Infinity, g = null
  for (const o of DER[k].obst) {
    if (o.g === skip) continue
    const d = sdShape(o, x, z)
    if (d < m) { m = d; g = o.g }
  }
  NEAR.d = m; NEAR.g = g
  return NEAR
}
const obstDist = (x, z, skip, k = 0) => obstNear(x, z, skip, k).d
const wallDist = (x, z) => Math.min(CAGE_W / 2 - Math.abs(x), CAGE_D / 2 - Math.abs(z))
// opts: { obst, wall, skip, k } (skip = grup collider yang diabaikan, mis. wahana yang memang dituju; k = indeks kandang)
function spotOk(x, z, { obst = WP_OBST, wall = WP_WALL, skip, k = 0 } = {}) {
  return wallDist(x, z) >= wall && obstDist(x, z, skip, k) >= obst
}
// Titik valid terdekat dari (x,z): mencari cincin makin besar. Jika (x,z) sudah valid, dikembalikan apa adanya.
function nearestFree(x, z, opts) {
  if (spotOk(x, z, opts)) return { x, z }
  for (let r = 0.15; r <= 7; r += 0.15) {
    const n = Math.max(12, Math.round(r * 16)), a0 = Math.random() * Math.PI * 2
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      if (spotOk(px, pz, opts)) return { x: px, z: pz }
    }
  }
  return { x: -0.5, z: -0.5 } // cadangan terakhir (area tengah kandang)
}
// Titik acak valid di lantai terbuka kandang (jalan bebas, sebar kuaci, hamster baru)
function freeSpot(opts = {}, tries = 40) {
  const lx = CAGE_W / 2 - WP_WALL, lz = CAGE_D / 2 - WP_WALL
  for (let i = 0; i < tries; i++) {
    const x = rnd(-lx, lx), z = rnd(-lz, lz)
    if (spotOk(x, z, opts)) return { x, z }
  }
  return nearestFree(rnd(-1.5, 1.5), rnd(-1, 0.5), opts)
}
// Arah (vektor satuan) menjauh dari halangan/dinding terdekat + jaraknya
function awayFrom(x, z, skip, k = 0) {
  let best = Infinity, ax = 0, az = 0
  for (const o of DER[k].obst) {
    if (o.g === skip) continue
    let cx, cz, rr = 0
    if (o.box) { cx = Math.min(Math.max(x, o.x0), o.x1); cz = Math.min(Math.max(z, o.z0), o.z1) }
    else {
      const sx = o.bx - o.ax, sz = o.bz - o.az, L2 = sx * sx + sz * sz
      const t = L2 > 0 ? Math.min(1, Math.max(0, ((x - o.ax) * sx + (z - o.az) * sz) / L2)) : 0
      cx = o.ax + sx * t; cz = o.az + sz * t; rr = o.r
    }
    const d = Math.hypot(x - cx, z - cz) - rr
    if (d < best) { best = d; ax = x - cx; az = z - cz }
  }
  for (const [d, nx, nz] of [[x + CAGE_W / 2, 1, 0], [CAGE_W / 2 - x, -1, 0], [z + CAGE_D / 2, 0, 1], [CAGE_D / 2 - z, 0, -1]]) {
    if (d < best) { best = d; ax = nx; az = nz }
  }
  const l = Math.hypot(ax, az)
  if (l < 1e-4) { const m = Math.hypot(x, z) || 1; return { x: -x / m, z: -z / m, d: best } } // tepat di pusat halangan: arahkan ke tengah kandang
  return { x: ax / l, z: az / l, d: best }
}
// Garis lurus a->b bebas halangan? (sampel tiap 0,12; toleransi kecil karena titik awal biasanya menempel halangan)
function pathClear(ax, az, bx, bz, skip, k = 0) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.12))
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n
    if (obstDist(x, z, skip, k) < HR - 0.04 || wallDist(x, z) < WALL_MARGIN - 0.04) return false
  }
  return true
}
// Waypoint belok baru saat hamster tertahan: menjauhi halangan terdekat, condong ke arah tujuan semula, jalurnya bebas.
function escapeSpot(x, z, gx, gz, skip, k = 0) {
  const aw = awayFrom(x, z, skip, k), gl = Math.hypot(gx - x, gz - z) || 1
  const gdx = (gx - x) / gl, gdz = (gz - z) / gl
  let best = null, bs = -Infinity
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a)
    for (const dist of [1.0, 1.7]) {
      const px = x + dx * dist, pz = z + dz * dist
      if (!spotOk(px, pz, { obst: WP_OBST, wall: HR + 0.3, skip, k }) || !pathClear(x, z, px, pz, skip, k)) continue
      const sc = (dx * aw.x + dz * aw.z) * 0.7 + (dx * gdx + dz * gdz) * 0.3 + Math.random() * 0.15
      if (sc > bs) { bs = sc; best = { x: px, z: pz } }
    }
  }
  return best
}
// Titik berdiri hamster di depan ujung bola pipa botol kandang k (koordinat dunia) + arah hadap (yaw) ke pipa
const bottleStand = (k) => {
  const C = cageCenter(k), B = DER[k].bottle
  const p = nearestFree(B.stand.x, B.stand.z, { obst: HR + 0.05, wall: HR + 0.3, skip: 'bottle', k })
  return { x: C.x + p.x, z: C.z + p.z, yaw: B.yaw }
}
// Koordinat dunia ujung bola logam pipa sedot kandang k
const nozzleTipWorld = (k) => { const C = cageCenter(k), B = DER[k].bottle; return { x: C.x + B.tip.x, z: C.z + B.tip.z } }

/* ------------------- Validasi tata letak (merah/hijau) ------------------- */
const ownerName = (g) => {
  if (g && g.startsWith('bridge:')) { const b = BRIDGES.find((x) => x.id === g.slice(7)); return b ? `Lubang penghubung ${b.a + 1}↔${b.b + 1}` : 'Lubang penghubung' }
  return PROP_NAMES[g] || g
}
const shapeAABB = (s) => (s.box ? { x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1 }
  : { x0: Math.min(s.ax, s.bx) - s.r, x1: Math.max(s.ax, s.bx) + s.r, z0: Math.min(s.az, s.bz) - s.r, z1: Math.max(s.az, s.bz) + s.r })
function samplePts(s) { // titik sampel [x, z, r]: tepi kotak (r = 0) / sumbu kapsul (r = radius)
  const out = [], step = 0.12
  if (s.box) {
    const nx = Math.max(1, Math.ceil((s.x1 - s.x0) / step)), nz = Math.max(1, Math.ceil((s.z1 - s.z0) / step))
    for (let i = 0; i <= nx; i++) { const x = s.x0 + ((s.x1 - s.x0) * i) / nx; out.push([x, s.z0, 0], [x, s.z1, 0]) }
    for (let i = 1; i < nz; i++) { const z = s.z0 + ((s.z1 - s.z0) * i) / nz; out.push([s.x0, z, 0], [s.x1, z, 0]) }
  } else {
    const n = Math.max(1, Math.ceil(Math.hypot(s.bx - s.ax, s.bz - s.az) / step))
    for (let i = 0; i <= n; i++) out.push([s.ax + ((s.bx - s.ax) * i) / n, s.az + ((s.bz - s.az) * i) / n, s.r])
  }
  return out
}
const MIN_GAP_HARD = 0.32 // celah minimum antar-collider agar hamster (radius HR) masih bisa lewat
const MIN_GAP_SOFT = 0.05
// Jarak terdekat antar dua ruas garis 3D ([x,y,z] masing-masing) + titik terdekat di ruas pertama
function segDist3(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], c01 = (v) => Math.min(1, Math.max(0, v))
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r)
  let u = 0, t = 0
  if (a > 1e-9 && e > 1e-9) {
    const b = dot(d1, d2), den = a * e - b * b
    u = den > 1e-9 ? c01((b * f - c * e) / den) : 0
    t = (b * u + f) / e
    if (t < 0) { t = 0; u = c01(-c / a) } else if (t > 1) { t = 1; u = c01((b - c) / a) }
  } else if (a > 1e-9) u = c01(-c / a)
  else if (e > 1e-9) t = c01(f / e)
  const c1 = [p1[0] + d1[0] * u, p1[1] + d1[1] * u, p1[2] + d1[2] * u], c2 = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t]
  return { d: Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]), x: c1[0], z: c1[2] }
}
const TUN_CLASH = 1.3 // dua tabung (radius 0,62) bersentuhan bila jarak sumbunya < 1,24; sisakan sedikit celah
// Ruas terowongan yang keluar dari kandang k tetapi masih di bawah tepi kaca (y <= 5,3) hanya sah bila seluruhnya di udara bebas:
// tidak menembus/menempel dinding kaca kandang mana pun (kecuali dinding tujuan tempelan), tetap di atas meja, dan tidak menembus tabung lubang penghubung.
function tunnelOutsideIssue(s, k) {
  const Ck = cageCenter(k), r = s.r
  const pts = [0, 0.5, 1].map((t) => [Ck.x + s.ax + (s.bx - s.ax) * t, Ck.z + s.az + (s.bz - s.az) * t])
  for (let j = 0; j < CAGE_POS.length; j++) {
    if (j !== k && j >= OPEN.n) continue
    if (s.dockJ === j) continue
    const Cj = cageCenter(j)
    for (const [wx, wz] of pts) {
      const dx = Math.abs(wx - Cj.x) - CAGE_W / 2, dz = Math.abs(wz - Cj.z) - CAGE_D / 2
      const sd = dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz)
      if (sd < r - 0.05) return j === k ? null : `Terowongan menembus dinding kaca Kandang ${j + 1}`
    }
  }
  if (pts.some(([wx, wz]) => Math.abs(wx) > TABLE_AX || Math.abs(wz) > TABLE_AZ)) return 'Terowongan keluar dari meja'
  const ym = (s.ay + s.by) / 2
  if (ym < 2.4) {
    for (const br of bridgesOpen(OPEN.n, OPEN.ub)) {
      const h = segDist3([pts[0][0], s.ay, pts[0][1]], [pts[2][0], s.by, pts[2][1]], [br.A.x, TUN_Y, br.A.z], [br.B.x, TUN_Y, br.B.z])
      if (h.d < TUN_CLASH) return `Terowongan menabrak terowongan penghubung ${br.a + 1}↔${br.b + 1}`
    }
  }
  return 'ok'
}
function validateCage(k) {
  const D = DER[k], issues = [], seen = new Set()
  const add = (owners, msg, x, z, soft = false) => {
    const id = owners.slice().sort().join('|') + msg
    if (seen.has(id)) return
    seen.add(id); issues.push({ owners, msg, x, z, soft })
  }
  // Lubang penghubung yang masih terkunci (belum dibeli) tidak ikut divalidasi
  const live = (g) => !(g && g.startsWith('bridge:')) || bridgeIsOpen(g.slice(7))
  const shapes = D.shapes.filter((s) => live(s.g)), keys = D.keys.filter((kp) => live(kp.g))
  const sp = shapes.map(samplePts), bb = shapes.map(shapeAABB)
  shapes.forEach((s, i) => { // 1. di dalam dinding kandang
    if (s.noBounds) return
    const b = bb[i], T = 0.05
    if (b.x0 < -CAGE_W / 2 - T || b.x1 > CAGE_W / 2 + T || b.z0 < -CAGE_D / 2 - T || b.z1 > CAGE_D / 2 + T) {
      if (s.g === 'tunnel' && s.s !== undefined) { // terowongan boleh keluar kandang asalkan di udara bebas (lihat tunnelOutsideIssue)
        const m = tunnelOutsideIssue(s, k)
        if (m === 'ok') return
        add(['tunnel'], m || `${ownerName(s.g)} keluar dari dinding kandang`, clampN((b.x0 + b.x1) / 2, -CAGE_W / 2 + 0.5, CAGE_W / 2 - 0.5), clampN((b.z0 + b.z1) / 2, -CAGE_D / 2 + 0.5, CAGE_D / 2 - 0.5),!!m)
        return
      }
      add([s.g], `${ownerName(s.g)} keluar dari dinding kandang`, clampN((b.x0 + b.x1) / 2, -CAGE_W / 2 + 0.5, CAGE_W / 2 - 0.5), clampN((b.z0 + b.z1) / 2, -CAGE_D / 2 + 0.5, CAGE_D / 2 - 0.5))
    }
  })
  for (let i = 0; i < shapes.length; i++) { // 2. jarak antar-properti
    for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i], b = shapes[j]
      if (a.g === b.g) continue
      if (a.conn === b.g || b.conn === a.g) continue // potongan terowongan yang menyambung ke lubang itu
      { // terowongan yang menanjak/melayang melintas di atas mulut lubang kaca (tabung lubang setinggi lantai): harus ada celah tegak
        const tn = a.g === 'tunnel' && a.overhead && b.g.startsWith('bridge:') ? a : b.g === 'tunnel' && b.overhead && a.g.startsWith('bridge:') ? b : null
        if (tn) {
          const br = tn === a ? b : a, h = segDist3([tn.ax, tn.ay, tn.az], [tn.bx, tn.by, tn.bz], [br.ax, TUN_Y, br.az], [br.bx, TUN_Y, br.bz])
          if (h.d < TUN_CLASH) add(['tunnel', br.g], `${ownerName('tunnel')} bertabrakan dengan ${ownerName(br.g)}`, h.x, h.z, true)
          continue
        }
      }
      if ((a.hi && b.g === 'trampoline') || (b.hi && a.g === 'trampoline')) continue // dasar tabung perosotan (>= 2,95) di atas puncak lompatan trampolin
      if (a.high || b.high) continue // terowongan yang jauh di atas semua wahana & botol
      // tabung perosotan yang tinggi di udara hanya perlu dicek terhadap botol (menempel di dinding), bukan benda di lantai
      // tanjakan terowongan yang di udara tetap dicek terhadap roda & perosotan (tinggi kedua wahana itu bisa menyentuhnya)
      const tOH = (o) => o.g === 'tunnel' && o.overhead, solid = (o) => o.g === 'wheel' || o.g === 'slide' || o.g === 'trampoline'
      const force = (tOH(a) && solid(b)) || (tOH(b) && solid(a))
      const reach = (o) => o.g === 'bottle' || o.g === 'trampoline' // menjangkau ke atas (botol di dinding; hamster melompat di atas trampolin): tabung di udara tetap dicek
      if (!force && ((a.overhead && !reach(b)) || (b.overhead && !reach(a)))) continue
      const need = a.hard && b.hard ? MIN_GAP_HARD : MIN_GAP_SOFT
      const A = bb[i], B = bb[j]
      if (Math.hypot(Math.max(0, A.x0 - B.x1, B.x0 - A.x1), Math.max(0, A.z0 - B.z1, B.z0 - A.z1)) > need + 0.2) continue
      let best = Infinity, px = 0, pz = 0
      for (const [x, z, r] of sp[i]) { const d = sdShape(b, x, z) - r; if (d < best) { best = d; px = x; pz = z } }
      for (const [x, z, r] of sp[j]) { const d = sdShape(a, x, z) - r; if (d < best) { best = d; px = x; pz = z } }
      if (best < need) add([a.g, b.g], `${ownerName(a.g)} ${best < MIN_GAP_SOFT ? 'bertabrakan dengan' : 'terlalu dekat dengan'} ${ownerName(b.g)}`, px, pz)
    }
  }
  { // 2b. tabung terowongan tidak boleh saling menembus (3D: lantai, tanjakan, dan lintasan di udara) — dengan dirinya sendiri maupun terowongan kandang lain
    const mine = shapes.filter((sh) => sh.g === 'tunnel' && sh.s !== undefined)
    const sJ = D.tunJ ? D.tunJ.s : 0 // jarak antar-potongan diukur sepanjang pohon pipa: utama <-> cabang lewat simpangan
    const treeDist = (A, B) => (A.arm === B.arm ? Math.abs(A.s - B.s) : A.arm === 'b' ? Math.abs(B.s - sJ) + A.s : Math.abs(A.s - sJ) + B.s)
    for (let x = 0; x < mine.length; x++) {
      for (let y = x + 1; y < mine.length; y++) {
        const A = mine[x], B = mine[y]
        if (treeDist(A, B) < 2.4) continue // potongan yang bersebelahan di sepanjang pipa (termasuk di tanjakan miring & di sekitar simpangan T) bukan persilangan
        if (Math.min(A.ax, A.bx) - 1.5 > Math.max(B.ax, B.bx) || Math.max(A.ax, A.bx) + 1.5 < Math.min(B.ax, B.bx) || Math.min(A.az, A.bz) - 1.5 > Math.max(B.az, B.bz) || Math.max(A.az, A.bz) + 1.5 < Math.min(B.az, B.bz)) continue // saringan cepat: kotak batas berjauhan
        const h = segDist3([A.ax, A.ay, A.az], [A.bx, A.by, A.bz], [B.ax, B.ay, B.az], [B.bx, B.by, B.bz])
        if (h.d < TUN_CLASH) add(['tunnel'], 'Terowongan menyilang dirinya sendiri', h.x, h.z, true)
      }
    }
    const Ck = cageCenter(k)
    for (let j = 0; j < CAGE_POS.length; j++) { // terowongan melayang ke kandang lain tidak boleh menembus terowongan di sana
      if (j === k || j >= OPEN.n || !DER[j]) continue
      const Cj = cageCenter(j), dx = Cj.x - Ck.x, dz = Cj.z - Ck.z
      const other = DER[j].shapes.filter((sh) => sh.g === 'tunnel' && sh.s !== undefined)
      for (const A of mine) {
        for (const B of other) {
          const bx0 = B.ax + dx, bz0 = B.az + dz, bx1 = B.bx + dx, bz1 = B.bz + dz
          if (Math.min(A.ax, A.bx) - 1.5 > Math.max(bx0, bx1) || Math.max(A.ax, A.bx) + 1.5 < Math.min(bx0, bx1) || Math.min(A.az, A.bz) - 1.5 > Math.max(bz0, bz1) || Math.max(A.az, A.bz) + 1.5 < Math.min(bz0, bz1)) continue
          const h = segDist3([A.ax, A.ay, A.az], [A.bx, A.by, A.bz], [bx0, B.ay, bz0], [bx1, B.by, bz1])
          if (h.d < TUN_CLASH) add(['tunnel'], `Terowongan menabrak terowongan Kandang ${j + 1}`, h.x, h.z, true)
        }
      }
    }
  }
  ;[['', D.tunConn, D.tunDock, D.tunDrop], ['Cabang: ', D.tunBr && D.tunBr.conn, D.tunBr && D.tunBr.dock, D.tunBr && D.tunBr.drop]].forEach(([pre, tcn, tdk, tdr]) => { // ujung jalur utama & cabang
    if (tcn && !tcn.ok) add(['tunnel', `bridge:${tcn.id}`], `${pre}Ujung terowongan belum sampai ke lubang kaca (harus di lantai & maks. 8 unit dari mulut lubang)`, tcn.x, tcn.z)
    if (tdk) {
      if (!tdk.ok) add(['tunnel'], pre + dockWhyMsg(tdk), tdk.x, tdk.z)
      else if (tdk.j >= OPEN.n) add(['tunnel'], `${pre}Kandang ${tdk.j + 1} (tujuan tempelan) belum dibuka`, tdk.x, tdk.z)
    }
    if (tdr) {
      if (!tdr.ok) add(['tunnel'], `${pre}Ujung jatuhan belum berada di atas lantai kandang tetangga (naikkan sampai melewati dinding kaca)`, tdr.x, tdr.z)
      else if (tdr.j >= OPEN.n) add(['tunnel'], `${pre}Kandang ${tdr.j + 1} (tujuan jatuhan) belum dibuka`, tdr.x, tdr.z)
    }
  })
  if (D.tunConn && D.tunBr && D.tunBr.conn && D.tunConn.id === D.tunBr.conn.id) add(['tunnel', `bridge:${D.tunConn.id}`], 'Jalur utama & cabang menyambung ke lubang kaca yang sama', D.tunBr.conn.x, D.tunBr.conn.z)
  keys.forEach((kp) => { // 3. titik kunci animasi hamster harus bebas
    const n = obstNear(kp.x, kp.z, kp.skip, k), d = n.d, g = n.g
    if (d < kp.obst) add([kp.g, g].filter(Boolean), `${kp.label} terhalang${g ? ' ' + ownerName(g) : ''}`, kp.x, kp.z)
    else if (wallDist(kp.x, kp.z) < kp.wall) add([kp.g], `${kp.label} terlalu dekat dinding`, kp.x, kp.z)
  })
  return issues
}
function getValidation(k) {
  const v = LAYOUT.cv.join(',') // terowongan satu kandang bisa menembus terowongan kandang lain -> cache berlaku selama SEMUA kandang tak berubah
  if (!VAL[k] || VAL[k].v !== v) VAL[k] = { v, issues: validateCage(k) }
  return VAL[k].issues
}
// Masalah yang melibatkan properti `g` ('slide' | 'wheel' | 'tunnel' | 'bottle' | 'trampoline' | 'bridge:<id>') di kandang yang relevan
function ownerIssues(k, g) {
  if (g.startsWith('bridge:')) {
    const br = BRIDGES.find((b) => b.id === g.slice(7))
    return br ? [br.a, br.b].flatMap((c) => getValidation(c).filter((i) => i.owners.includes(g))) : []
  }
  return getValidation(k).filter((i) => i.owners.includes(g))
}
const layoutProblems = (cageCount) => Array.from({ length: cageCount }, (_, k) => getValidation(k).map((i) => ({ ...i, k }))).flat()

/* ---------------------- Operasi edit (dipakai UI & drag) ---------------------- */
function layoutPlace(k, type, patch, o = {}) {
  const prev = LAYOUT.cages[k][type]
  let n = normProp(type, { ...prev, ...patch })
  if (type === 'slide') n = flushPolicy(n, o)
  LAYOUT.cages[k][type] = n
  touchCages([k])
  return n
}
function setBridgeT(id, t) {
  const sp = BRIDGE_SPEC.find((s) => s.id === id), br = BRIDGES.find((b) => b.id === id)
  if (!sp || !br) return
  const n = r2(clampN(t, -bridgeRange(sp.o), bridgeRange(sp.o)))
  LAYOUT.bridges[id] = n
  refreshBridge(br, n)
  touchCages([sp.a, sp.b])
}
// Geser dx/dz (sumbu dunia: +x kanan, +z ke arah depan/bawah layar) untuk properti terpilih
function layoutNudge(sel, dx, dz) {
  const { k, type } = sel
  if (type === 'bridge') {
    const br = BRIDGES.find((b) => b.id === sel.id); if (!br) return
    return setBridgeT(sel.id, br.t + (br.o === 'h' ? dz : dx))
  }
  const p = LAYOUT.cages[k][type]
  if (type === 'bottle') { // sepanjang dinding tempat botol menempel
    const along = p.wall === 'left' || p.wall === 'right' ? dz : dx
    return layoutPlace(k, 'bottle', { s: p.s + along })
  }
  const nx = p.x + dx, nz = p.z + dz
  const away = type === 'slide' && p.flush && slideDmin({ ...p, x: nx, z: nz }) > slideDmin(p) + 0.01
  layoutPlace(k, type, { x: nx, z: nz }, { away })
}
// Geser properti seminimal mungkin agar seluruh jejaknya (kotak + tabung) masuk ke dalam dinding kandang
function fitInside(k, type) {
  const bs = DER[k].shapes.filter((s) => s.g === type && !s.noBounds).map(shapeAABB)
  if (!bs.length) return
  const x0 = Math.min(...bs.map((b) => b.x0)), x1 = Math.max(...bs.map((b) => b.x1))
  const z0 = Math.min(...bs.map((b) => b.z0)), z1 = Math.max(...bs.map((b) => b.z1))
  const dx = x0 < -FACE_X ? -FACE_X - x0 : x1 > FACE_X ? FACE_X - x1 : 0
  const dz = z0 < -FACE_Z ? -FACE_Z - z0 : z1 > FACE_Z ? FACE_Z - z1 : 0
  if (!dx && !dz) return
  const p = LAYOUT.cages[k][type]
  const n = normProp(type, { ...p, x: p.x + dx, z: p.z + dz })
  if (type === 'slide' && n.flush && slideDmin(n) > 0.01) n.flush = false
  LAYOUT.cages[k][type] = n
  touchCages([k])
}
// Cari posisi geser botol pada dinding `wall` yang bebas tabrakan (terdekat dari s0); jika tidak ada, tetap s0 (merah)
function bottleBestS(k, wall, s0) {
  const R = bottleRange(wall), cur = LAYOUT.cages[k].bottle
  const cands = []
  for (let s = -R; s <= R + 1e-6; s += 0.2) cands.push(r2(s))
  cands.sort((a, b) => Math.abs(a - s0) - Math.abs(b - s0))
  for (const s of cands) {
    LAYOUT.cages[k].bottle = normProp('bottle', { ...cur, wall, s })
    rebuildCage(k); LAYOUT.cv[k]++ // cv naik agar cache validasi tidak dipakai
    if (!ownerIssues(k, 'bottle').length) return s
  }
  return clampN(s0, -R, R)
}
function layoutRotate(sel) { // putar 90° (botol: pindah ke dinding kaca berikutnya, posisi geser dicari yang aman)
  const { k, type } = sel
  if (type === 'bridge') return
  const p = LAYOUT.cages[k][type]
  if (type === 'bottle') {
    const wall = WALLS[(WALLS.indexOf(p.wall) + 1) % 4], s = bottleBestS(k, wall, 0)
    LAYOUT.cages[k].bottle = normProp('bottle', { ...p, wall, s })
    return touchCages([k])
  }
  layoutPlace(k, type, { rot: (p.rot + 1) % 4 })
  fitInside(k, type)
}
function layoutReset(sel) {
  const { k, type } = sel
  if (type === 'bridge') { const sp = BRIDGE_SPEC.find((s) => s.id === sel.id); return sp && setBridgeT(sel.id, sp.t0) }
  const n = DEFAULT_PROP[type]()
  if (type === 'tunnel') { const kt = LAYOUT.cages[k].tunnel; n.ext = (kt.ext || []).slice(); n.conn = kt.conn || null; n.drop = !!kt.drop; n.dock = !!kt.dock; n.br = kt.br ? JSON.parse(JSON.stringify(kt.br)) : null } // potongan, sambungan & jatuhan yang sudah dibeli tidak hilang saat reset posisi
  LAYOUT.cages[k][type] = n
  touchCages([k])
}
// Cari posisi trampolin kandang k yang lolos validasi (terdekat dari posisi sekarang). Mengembalikan true bila posisinya DIGESER.
// Tidak memancarkan event (aman dipanggil saat render); pemanggil yang memutuskan perlu touchCages atau tidak.
function fitTrampoline(k) {
  if (!TRAMP.on) return false
  const hard = () => ownerIssues(k, 'trampoline').some((i) => !i.soft)
  if (!hard()) return false
  const cur = LAYOUT.cages[k].trampoline, d0 = DEFAULT_PROP.trampoline()
  const cands = []
  for (let x = -7.5; x <= 7.5 + 1e-6; x += 0.5) for (let z = -4; z <= 4 + 1e-6; z += 0.5) cands.push([r2(x), r2(z)])
  cands.sort((a, b) => Math.hypot(a[0] - d0.x, a[1] - d0.z) - Math.hypot(b[0] - d0.x, b[1] - d0.z))
  for (const [x, z] of cands) {
    LAYOUT.cages[k].trampoline = normProp('trampoline', { x, z })
    rebuildCage(k); LAYOUT.cv[k]++ // cv naik agar cache validasi tidak dipakai
    if (!hard()) return true
  }
  LAYOUT.cages[k].trampoline = cur // tidak ada tempat kosong: tetap di posisi lama (merah di Mode Atur Layout)
  rebuildCage(k); LAYOUT.cv[k]++
  return false
}
// Sinkronkan status "trampolin sudah dibeli" ke collider/validasi seluruh kandang. Dipanggil <App> saat render (hanya bekerja bila status berubah).
// Juga memantau levels.trampoline: naik dari Lv. 3 ke Lv. 4 mengubah bentuk (1 matras -> angka 8), jadi collider dibangun ulang (rebuildCage) dan posisi dicari
// ulang (fitTrampoline) bila rakitan yang lebih lebar menyentuh wahana lain.
function syncTrampoline(on, lv = 1) {
  if (TRAMP.on === on && TRAMP.lv === lv) return
  const reshape = TRAMP.on !== on || (on && trampCap(TRAMP.lv) !== trampCap(lv)) // level di dalam kelompok bentuk yang sama (1–3, 4–5) tidak mengubah collider
  TRAMP.on = on; TRAMP.lv = lv
  if (!reshape) return
  CAGE_POS.forEach((_, k) => { rebuildCage(k); LAYOUT.cv[k]++ })
  if (on) CAGE_POS.forEach((_, k) => fitTrampoline(k)) // rakitan yang sudah diubah pemain / bentuk angka 8 bisa menutupi wahana lain: cari tempat kosong
  LAYOUT.ver++; scheduleLayoutSave()
}
// ---- Lengan terowongan: jalur utama ('m') atau cabang dari simpangan T ('b'). Sub-objek lengan = { ext, conn, drop, dock }.
const armOf = (p, arm) => (arm === 'b' ? p.br : p)
const withArm = (p, arm, patch) => normProp('tunnel', arm === 'b' ? { ...p, br: { ...p.br, ...patch } } : { ...p, ...patch })
const armCtrlOf = (p, arm) => (arm === 'b' ? branchCtrl(p) : tunnelCtrl(p.ext || []))
const armEndY = (p, arm) => { const c = armCtrlOf(p, arm); return c ? c[c.length - 1][1] : TUN_Y }
const armRes = (f, arm) => (arm === 'b' ? f.branch : f)
const armLabel = (arm) => (arm === 'b' ? 'cabang' : 'jalur utama')
// Pasang 1 potongan perpanjangan. Ditolak (tanpa mengubah apa pun) bila potongan baru menimbulkan masalah baru, mis. keluar dinding kandang,
// menabrak wahana, atau menyilang dirinya sendiri. Harga/koin ditangani <App>.
function tryAddTunnelExt(k, code, arm = 'm') {
  const p = LAYOUT.cages[k].tunnel, a = armOf(p, arm)
  if (!a) return { ok: false, msg: 'Pasang simpangan T dulu untuk membuat cabang' }
  const ext = a.ext || []
  if (!TUN_EXT_MOD[code]) return { ok: false, msg: 'Potongan tidak dikenal' }
  if (a.conn) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah tersambung ke lubang kaca. Lepas sambungannya dulu untuk menambah potongan.` }
  if (a.drop) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah berupa jatuhan ke kandang sebelah. Lepas jatuhannya dulu untuk menambah potongan.` }
  if (a.dock) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah menempel ke kaca kandang lain. Lepas tempelannya dulu untuk menambah potongan.` }
  if (isJn(code)) {
    if (arm === 'b') return { ok: false, msg: 'Cabang tidak bisa bercabang lagi (maksimal 1 simpangan T per terowongan)' }
    if (hasJunction(ext)) return { ok: false, msg: 'Terowongan ini sudah punya simpangan T (maksimal 1)' }
  }
  if (ext.length >= (arm === 'b' ? TUN_BR_MAX : TUN_EXT_MAX)) return { ok: false, msg: `${arm === 'b' ? 'Cabang' : 'Terowongan'} sudah maksimal (${arm === 'b' ? TUN_BR_MAX : TUN_EXT_MAX} potongan)` }
  const y = armEndY(p, arm)
  if (code === 'U' && y >= TUN_Y_MAX - 0.01) return { ok: false, msg: `Terowongan sudah setinggi maksimum (${TUN_Y_MAX} unit)` }
  if (code === 'D' && y <= TUN_Y + 0.01) return { ok: false, msg: 'Terowongan sudah berada di lantai, tidak bisa turun lagi' }
  const old = new Set(ownerIssues(k, 'tunnel').map((i) => i.msg))
  LAYOUT.cages[k].tunnel = withArm(p, arm, { ext: [...ext, code] })
  touchCages([k])
  const fresh = ownerIssues(k, 'tunnel').filter((i) => !old.has(i.msg))
  if (fresh.length) {
    LAYOUT.cages[k].tunnel = p
    touchCages([k])
    return { ok: false, msg: `Tidak bisa dipasang: ${fresh[0].msg}. Geser/putar terowongan di Mode Edit dulu.` }
  }
  return { ok: true }
}
const connWhyMsg = (c) => (c && c.why === 'high' ? 'Ujung terowongan masih di atas lantai. Turunkan dulu dengan potongan ⬇️ Turunan sampai menyentuh lantai.'
  : c && c.why === 'far' ? `Ujung terowongan terlalu jauh dari lubang (maks. ${TUN_CONN_MAX} unit). Dekatkan atau pakai 🧲 Sambung Otomatis.`
  : c && c.why === 'near' ? 'Ujung terowongan menimpa mulut lubang kaca. Geser sedikit menjauh.'
  : 'Ujung terowongan belum bisa disambung ke lubang itu.')
const exitBusy = (p, arm) => { const a = armOf(p, arm); return a.conn ? 'tersambung ke lubang kaca' : a.drop ? 'berupa jatuhan' : a.dock ? 'menempel ke kaca' : null }
// Sambungkan ujung lengan ke lubang kaca `bid` (harus sudah dibeli & milik kandang ini). Syaratnya longgar: ujung di lantai (y <= 1) dan 0,2–8 unit dari mulut; lengkung Hermite dibuat otomatis.
function tryConnectTunnel(k, bid, arm = 'm') {
  const p = LAYOUT.cages[k].tunnel
  if (!armOf(p, arm)) return { ok: false, msg: 'Pasang simpangan T dulu untuk membuat cabang' }
  const busy = exitBusy(p, arm)
  if (busy) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah ${busy}. Lepas dulu.` }
  const other = armOf(p, arm === 'b' ? 'm' : 'b')
  if (other && other.conn === bid) return { ok: false, msg: 'Lubang kaca itu sudah dipakai jalur satunya' }
  if (!bridgeMouth(bid, k)) return { ok: false, msg: 'Lubang kaca itu bukan milik kandang ini' }
  if (!bridgeIsOpen(bid)) return { ok: false, msg: 'Beli terowongan penghubung itu dulu' }
  const pre = armRes(tunnelFull(withArm(p, arm, { conn: bid }), k), arm)
  if (!pre.conn.ok) return { ok: false, msg: connWhyMsg(pre.conn) }
  const old = new Set(ownerIssues(k, 'tunnel').map((i) => i.msg))
  LAYOUT.cages[k].tunnel = withArm(p, arm, { conn: bid })
  touchCages([k])
  const fresh = ownerIssues(k, 'tunnel').filter((i) => !old.has(i.msg))
  if (fresh.length) {
    LAYOUT.cages[k].tunnel = p
    touchCages([k])
    return { ok: false, msg: `Tidak bisa disambung: ${fresh[0].msg}. Coba 🧲 Sambung Otomatis atau geser terowongan di Mode Edit.` }
  }
  return { ok: true }
}
// Arahkan & sambung otomatis: mencari posisi + putaran terowongan terdekat yang lengkung sambungannya mulus & tidak menimbulkan masalah baru.
function tryAutoConnectTunnel(k, bid, arm = 'm') {
  const p = LAYOUT.cages[k].tunnel
  if (!armOf(p, arm)) return { ok: false, msg: 'Pasang simpangan T dulu untuk membuat cabang' }
  const busy = exitBusy(p, arm)
  if (busy) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah ${busy}. Lepas dulu.` }
  const other = armOf(p, arm === 'b' ? 'm' : 'b')
  if (other && other.conn === bid) return { ok: false, msg: 'Lubang kaca itu sudah dipakai jalur satunya' }
  if (!bridgeMouth(bid, k)) return { ok: false, msg: 'Lubang kaca itu bukan milik kandang ini' }
  if (!bridgeIsOpen(bid)) return { ok: false, msg: 'Beli terowongan penghubung itu dulu' }
  if (armEndY(p, arm) > TUN_FLOOR_END_Y) return { ok: false, msg: connWhyMsg({ why: 'high' }) }
  const nb = armCtrlOf(p, arm).length
  const cands = []
  for (let rot = 0; rot < 4; rot++) {
    for (let dx = -5; dx <= 5.001; dx += 0.5) {
      for (let dz = -4; dz <= 4.001; dz += 0.5) {
        const c = withArm({ ...p, x: p.x + dx, z: p.z + dz, rot }, arm, { conn: bid })
        const f = armRes(tunnelFull(c, k), arm)
        if (!f.conn || !f.conn.ok) continue
        let turn = 0, len = 0
        for (let i = Math.max(1, nb - 2); i < f.ctrl.length - 1; i++) { // total belokan & panjang pada lengkung sambungan
          const A = f.ctrl[i - 1], B = f.ctrl[i], C = f.ctrl[i + 1]
          const a1 = Math.atan2(B[2] - A[2], B[0] - A[0]), a2 = Math.atan2(C[2] - B[2], C[0] - B[0])
          let da = Math.abs(a2 - a1); if (da > Math.PI) da = 2 * Math.PI - da
          turn += da; len += Math.hypot(C[0] - B[0], C[2] - B[2])
        }
        const score = turn + 0.12 * Math.hypot(dx, dz) + (rot !== p.rot ? 0.25 : 0) + 0.3 * Math.max(0, len / Math.max(0.5, f.conn.dist) - 1)
        cands.push({ c, score })
      }
    }
  }
  cands.sort((a, b) => a.score - b.score)
  const oldT = new Set(ownerIssues(k, 'tunnel').map((i) => i.msg)), oldB = new Set(ownerIssues(k, `bridge:${bid}`).map((i) => i.msg))
  for (const { c } of cands.slice(0, 80)) {
    LAYOUT.cages[k].tunnel = c
    rebuildCage(k); LAYOUT.cv[k]++ // uji tanpa memancarkan perubahan; cv naik agar cache validasi tidak dipakai
    if (!ownerIssues(k, 'tunnel').some((i) => !oldT.has(i.msg)) && !ownerIssues(k, `bridge:${bid}`).some((i) => !oldB.has(i.msg))) {
      touchCages([k])
      const moved = c.x !== p.x || c.z !== p.z || c.rot !== p.rot
      return { ok: true, moved }
    }
  }
  LAYOUT.cages[k].tunnel = p
  touchCages([k])
  return { ok: false, msg: 'Tidak ada posisi/arah yang muat untuk menyambung ke lubang itu. Longgarkan ruang di sekitar terowongan (geser wahana) atau pendekkan potongannya.' }
}
// Kandang tujuan jatuhan untuk ujung lengan saat ini: { ok, j, y } (geometri saja; keterbukaan kandang dicek terpisah)
const tunnelDropTarget = (k, arm = 'm') => { const p = LAYOUT.cages[k].tunnel; const c = armCtrlOf(p, arm); return c ? tunnelDropInfo(p, k, c) : { ok: false, j: -1, y: TUN_Y } }
// Pasang ujung jatuhan: ujung pipa berakhir di udara (cincin kayu) di atas kandang tetangga yang sudah terbuka
function tryDropTunnel(k, arm = 'm') {
  const p = LAYOUT.cages[k].tunnel
  if (!armOf(p, arm)) return { ok: false, msg: 'Pasang simpangan T dulu untuk membuat cabang' }
  const busy = exitBusy(p, arm)
  if (busy) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah ${busy}. Lepas dulu.` }
  const di = tunnelDropTarget(k, arm)
  if (di.y <= TUN_AIR_Y) return { ok: false, msg: `Ujung terowongan harus lebih tinggi dari dinding kaca (> ${TUN_AIR_Y.toFixed(1)}). Naikkan dengan potongan ⬆️ Tanjakan.` }
  if (!di.ok) return { ok: false, msg: 'Ujung terowongan belum berada di atas lantai kandang tetangga. Tambah potongan lurus/belok sampai tepat di atas kandang tujuan.' }
  if (di.j >= OPEN.n) return { ok: false, msg: `Buka Kandang ${di.j + 1} dulu sebelum menjatuhkan hamster ke sana` }
  const old = new Set(ownerIssues(k, 'tunnel').map((i) => i.msg))
  LAYOUT.cages[k].tunnel = withArm(p, arm, { drop: true })
  touchCages([k])
  const fresh = ownerIssues(k, 'tunnel').filter((i) => !old.has(i.msg))
  if (fresh.length) {
    LAYOUT.cages[k].tunnel = p
    touchCages([k])
    return { ok: false, msg: `Tidak bisa dipasang: ${fresh[0].msg}` }
  }
  return { ok: true, j: di.j }
}
// Kandang/dinding tujuan tempelan untuk ujung lengan saat ini (geometri saja; keterbukaan kandang dicek terpisah)
const tunnelDockTarget = (k, arm = 'm') => { const p = LAYOUT.cages[k].tunnel; const c = armCtrlOf(p, arm); return c ? tunnelDockInfo(p, k, c) : { ok: false, why: 'far', j: -1, y: TUN_Y } }
// Tempelkan ujung lengan ke dinding kaca kandang lain (sisi mana pun): lengkung dibuat otomatis, hamster keluar dari lubang di kaca lalu mendarat di kandang itu
function tryDockTunnel(k, arm = 'm') {
  const p = LAYOUT.cages[k].tunnel
  if (!armOf(p, arm)) return { ok: false, msg: 'Pasang simpangan T dulu untuk membuat cabang' }
  const busy = exitBusy(p, arm)
  if (busy) return { ok: false, msg: `Ujung ${armLabel(arm)} sudah ${busy}. Lepas dulu.` }
  const di = tunnelDockTarget(k, arm)
  if (!di.ok) return { ok: false, msg: dockWhyMsg(di) }
  if (di.j >= OPEN.n) return { ok: false, msg: `Buka Kandang ${di.j + 1} dulu sebelum menempelkan terowongan ke kacanya` }
  const old = new Set(ownerIssues(k, 'tunnel').map((i) => i.msg))
  LAYOUT.cages[k].tunnel = withArm(p, arm, { dock: true })
  touchCages([k])
  const fresh = ownerIssues(k, 'tunnel').filter((i) => !old.has(i.msg))
  if (fresh.length) {
    LAYOUT.cages[k].tunnel = p
    touchCages([k])
    return { ok: false, msg: `Tidak bisa ditempel: ${fresh[0].msg}` }
  }
  return { ok: true, j: di.j, wall: di.wall }
}
// Lepas sambungan lubang kaca / ujung jatuhan / tempelan kaca, atau potongan terakhir bila tak ada; mengembalikan { code, price } (harga yang dulu dibayar), { error } bila ditolak, atau null
function removeTunnelExt(k, arm = 'm') {
  const p = LAYOUT.cages[k].tunnel, a = armOf(p, arm)
  if (!a) return null
  const ext = a.ext || []
  if (a.conn) { LAYOUT.cages[k].tunnel = withArm(p, arm, { conn: null }); touchCages([k]); return { code: 'C', price: TUN_CONN_PRICE } }
  if (a.drop) { LAYOUT.cages[k].tunnel = withArm(p, arm, { drop: false }); touchCages([k]); return { code: 'X', price: TUN_DROP_PRICE } }
  if (a.dock) { LAYOUT.cages[k].tunnel = withArm(p, arm, { dock: false }); touchCages([k]); return { code: 'K', price: TUN_DOCK_PRICE } }
  if (!ext.length) return null
  const code = ext[ext.length - 1], price = tunnelExtPrice(code, ext.length - 1)
  if (arm === 'm' && isJn(code) && p.br && ((p.br.ext || []).length || p.br.conn || p.br.drop || p.br.dock)) return { error: 'Lepas dulu semua potongan & ujung cabang sebelum melepas simpangan T' }
  LAYOUT.cages[k].tunnel = withArm(p, arm, { ext: ext.slice(0, -1) })
  touchCages([k])
  return { code, price }
}
// ---- Rakitan siap pakai (preset): terowongan lengkap yang sudah disusun di script. Ditempatkan otomatis di posisi/putaran yang muat di kandang pilihan.
// exits.main / exits.branch = 'drop' (jatuh ke kandang sebelah) | 'dock' (menempel ke kaca kandang lain); kosong = ujung terbuka.
const TUN_PRESET_DISCOUNT = 0.9 // paket lebih murah 10% dari membeli potongan satu per satu
const TUN_PRESETS = [
  { id: 'kosong', icon: '↺', name: 'Pipa Dasar', desc: 'Kembalikan ke pipa lurus pendek bawaan. Potongan lama dijual setengah harga.', ext: [], exits: {} },
  { id: 'lorong', icon: '➡️', name: 'Lorong Lurus', desc: 'Pipa lurus panjang di lantai. Ujungnya terbuka, enak buat lari-larian.', ext: ['S', 'S'], exits: {} },
  { id: 'zigzag', icon: '〰️', name: 'Zig-zag Lantai', desc: 'Pipa berbentuk S di lantai dengan belokan 45°; ringkas dan muat di mana saja.', ext: ['L', 'R'], exits: {} },
  { id: 'gundukan', icon: '⛰️', name: 'Gundukan', desc: 'Pipa naik lalu turun lagi seperti bukit kecil, tetap di dalam kandang.', ext: ['U', 'D'], exits: {} },
  { id: 'simpang', icon: '⑂', name: 'Simpang T Lantai', desc: 'Pipa lantai dengan simpangan T (3 lubang): hamster memilih lurus atau masuk ke cabang.', ext: ['J'], br: ['S', 'S'], exits: {} },
  { id: 'jatuh', icon: '🪂', name: 'Jembatan Udara + Jatuhan', desc: 'Naik melewati kaca lalu jatuh ke kandang sebelah (koin bonus).', ext: ['U', 'U', 'U', 'S', 'S'], exits: { main: 'drop' } },
  { id: 'tempel', icon: '🧲', name: 'Tempel ke Kaca Sebelah', desc: 'Naik, melintas di udara, lalu menempel ke dinding kaca kandang lain.', ext: ['U', 'U', 'U', 'S'], exits: { main: 'dock' } },
  { id: 'dua', icon: '🔀', name: 'Dua Jalan Keluar', desc: 'Simpangan T di udara: satu jalur jatuh ke kandang lain, cabangnya menempel ke kaca kandang lain.', ext: ['U', 'U', 'U', 'J', 'S'], br: ['R'], exits: { main: 'drop', branch: 'dock' } },
  { id: 'dua-kaca', icon: '🧲', name: 'Dua Tempelan Kaca', desc: 'Simpangan T di udara: kedua jalurnya menempel ke dinding kaca kandang lain, hamster memilih salah satu.', ext: ['U', 'U', 'U', 'J'], br: ['S', 'S', 'R'], exits: { main: 'dock', branch: 'dock' } },
]
const exitPrice = (e) => (e === 'drop' ? TUN_DROP_PRICE : e === 'dock' ? TUN_DOCK_PRICE : 0)
const listPrice = (list) => (list || []).reduce((t, c, i) => t + tunnelExtPrice(c, i), 0)
const presetPrice = (pr) => Math.round(((listPrice(pr.ext) + listPrice(pr.br) + exitPrice(pr.exits.main) + exitPrice(pr.exits.branch)) * TUN_PRESET_DISCOUNT) / 5) * 5
// Harga yang dulu dibayar untuk isi terowongan p (dasar pengembalian 50% saat diganti)
function tunnelValue(p) {
  const arm = (a) => (a ? listPrice(a.ext) + (a.conn ? TUN_CONN_PRICE : 0) + (a.drop ? TUN_DROP_PRICE : 0) + (a.dock ? TUN_DOCK_PRICE : 0) : 0)
  return arm(p) + arm(p.br)
}
const MIRROR = { L: 'R', R: 'L', P: 'Q', Q: 'P', J: 'H', H: 'J' } // versi cermin (kiri <-> kanan)
const mirrorList = (list) => list.map((c) => MIRROR[c] || c)
const presetProp = (pr, base, mir = false) => normProp('tunnel', {
  ...base, ext: mir ? mirrorList(pr.ext) : pr.ext.slice(), conn: null, drop: pr.exits.main === 'drop', dock: pr.exits.main === 'dock',
  br: pr.br ? { ext: mir ? mirrorList(pr.br) : pr.br.slice(), conn: null, drop: pr.exits.branch === 'drop', dock: pr.exits.branch === 'dock' } : null,
})
// Pasang preset di kandang k: mengganti terowongan sekarang. Mencari posisi/putaran terdekat yang valid (tanpa masalah apa pun pada terowongan) dan, bila preset punya ujung
// jatuhan/tempelan, yang benar-benar mengarah ke kandang lain yang sudah terbuka. Gagal = tidak ada yang berubah.
function tryApplyPreset(k, id) {
  const pr = TUN_PRESETS.find((x) => x.id === id)
  if (!pr) return { ok: false, msg: 'Rakitan tidak dikenal' }
  const p = LAYOUT.cages[k].tunnel, need = [['m', pr.exits.main], ['b', pr.exits.branch]].filter(([, e]) => e)
  if (need.length && OPEN.n < 2) return { ok: false, msg: 'Rakitan ini butuh kandang tetangga yang sudah terbuka' }
  const cands = []
  const symmetric = !pr.ext.some((c) => MIRROR[c]) && !(pr.br || []).some((c) => MIRROR[c])
  for (const mir of symmetric ? [false] : [false, true]) for (let rot = 0; rot < 4; rot++) {
    for (let dx = -6; dx <= 6.001; dx += 0.5) {
      for (let dz = -5; dz <= 5.001; dz += 0.25) {
        const c = presetProp(pr, { ...p, x: p.x + dx, z: p.z + dz, rot }, mir)
        if (need.length) {
          const f = tunnelFull(c, k)
          if (!need.every(([arm, e]) => { const a = armRes(f, arm), info = a && (e === 'drop' ? a.drop : a.dock); return info && info.ok && info.j < OPEN.n })) continue
        }
        cands.push({ c, score: Math.hypot(dx, dz) + (rot !== p.rot ? 0.4 : 0) + (mir ? 0.3 : 0) })
      }
    }
  }
  cands.sort((a, b) => a.score - b.score)
  for (const { c } of cands.slice(0, 1500)) { // dicoba dari yang paling dekat; berhenti di yang pertama valid
    LAYOUT.cages[k].tunnel = c
    rebuildCage(k); LAYOUT.cv[k]++ // uji tanpa memancarkan perubahan
    if (!ownerIssues(k, 'tunnel').length) {
      touchCages([k])
      return { ok: true, moved: c.x !== p.x || c.z !== p.z || c.rot !== p.rot }
    }
  }
  LAYOUT.cages[k].tunnel = p
  touchCages([k])
  return { ok: false, msg: need.length ? 'Rakitan ini tidak muat di kandang itu (butuh ruang & kandang tujuan terbuka). Geser wahana lain atau coba kandang lain.' : 'Rakitan ini tidak muat di kandang itu. Geser wahana lain atau coba kandang lain.' }
}
function layoutResetCage(k) {
  const kt = (LAYOUT.cages[k] && LAYOUT.cages[k].tunnel) || {}
  const keepExt = (kt.ext || []).slice(), keepConn = kt.conn || null, keepDrop = !!kt.drop, keepDock = !!kt.dock, keepBr = kt.br ? JSON.parse(JSON.stringify(kt.br)) : null
  LAYOUT.cages[k] = defaultCageLayout()
  LAYOUT.cages[k].tunnel.ext = keepExt
  LAYOUT.cages[k].tunnel.conn = keepConn
  LAYOUT.cages[k].tunnel.drop = keepDrop
  LAYOUT.cages[k].tunnel.dock = keepDock
  LAYOUT.cages[k].tunnel.br = keepBr
  BRIDGE_SPEC.filter((s) => s.a === k || s.b === k).forEach((s) => { LAYOUT.bridges[s.id] = s.t0; refreshBridge(BRIDGES.find((b) => b.id === s.id), s.t0) })
  const ks = [...new Set([k, ...BRIDGE_SPEC.filter((s) => s.a === k || s.b === k).flatMap((s) => [s.a, s.b])])]
  touchCages(ks)
  if (fitTrampoline(k)) touchCages([k]) // posisi default trampolin tertutup terowongan yang dipertahankan: pindah ke tempat kosong
}

/* ----------------------- Muat / inisialisasi ----------------------- */
// Potongan terowongan berbayar yang terpaksa dilepas saat memuat tata letak tidak valid: nilainya dikembalikan penuh ke pemain (diambil <App> sekali saat dibuka)
const LAYOUT_REFUND = { coins: 0 }
// Reset Progres: semua kandang kembali ke tata letak bawaan, termasuk melepas semua potongan/rakitan terowongan yang sudah dibeli
function layoutResetAll() {
  LAYOUT.cages = CAGE_POS.map(() => defaultCageLayout())
  BRIDGE_SPEC.forEach((sp) => { LAYOUT.bridges[sp.id] = sp.t0; refreshBridge(BRIDGES.find((b) => b.id === sp.id), sp.t0) })
  touchCages(CAGE_POS.map((_, k) => k))
  CAGE_POS.forEach((_, k) => { if (fitTrampoline(k)) touchCages([k]) })
  saveLayoutNow()
}
function initLayout() {
  let raw = null
  try { raw = JSON.parse(localStorage.getItem(LAYOUT_KEY)) } catch (e) { raw = null }
  LAYOUT.cages = CAGE_POS.map((_, k) => {
    const c = raw && Array.isArray(raw.cages) ? raw.cages[k] : null
    const o = Object.fromEntries(PROP_TYPES.map((t) => [t, normProp(t, c && c[t])]))
    if (o.slide.flush) snapSlide(o.slide)
    return o
  })
  BRIDGE_SPEC.forEach((sp) => {
    const v = raw && raw.bridges ? raw.bridges[sp.id] : undefined
    LAYOUT.bridges[sp.id] = r2(numOr(v, sp.t0, -bridgeRange(sp.o), bridgeRange(sp.o)))
    refreshBridge(BRIDGES.find((b) => b.id === sp.id), LAYOUT.bridges[sp.id])
  })
  CAGE_POS.forEach((_, k) => rebuildCage(k))
  // Save lama/rusak yang menghasilkan tata letak tidak valid: kandang itu dikembalikan ke default agar game tidak pernah mulai dalam keadaan rusak
  CAGE_POS.forEach((_, k) => {
    if (getValidation(k).some((i) => !i.soft)) {
      console.warn(`[Hamster] Tata letak Kandang ${k + 1} tidak valid, dikembalikan ke default:`, getValidation(k).map((i) => i.msg).join('; '))
      layoutResetCage(k)
      if (getValidation(k).some((i) => !i.soft) && (LAYOUT.cages[k].tunnel.ext.length || LAYOUT.cages[k].tunnel.conn || LAYOUT.cages[k].tunnel.drop || LAYOUT.cages[k].tunnel.dock || LAYOUT.cages[k].tunnel.br)) { LAYOUT_REFUND.coins += tunnelValue(LAYOUT.cages[k].tunnel); LAYOUT.cages[k].tunnel.ext = []; LAYOUT.cages[k].tunnel.conn = null; LAYOUT.cages[k].tunnel.drop = false; LAYOUT.cages[k].tunnel.dock = false; LAYOUT.cages[k].tunnel.br = null; touchCages([k]) } // perpanjangan/sambungan tak muat di posisi default: dilepas
    }
  })
}
initLayout()

// Titik muncul hamster baru (lokal kandang): selalu di lantai terbuka, di luar collider & jauh dari dinding
const spawnSpot = (k = 0) => { const p = freeSpot({ k }); return [p.x, 0, p.z] }

export { LAYOUT_REFUND, layoutResetAll, catmull, FLOOR_Y, CAGE_W, CAGE_D, CAGE_H, CAGE_GAP, CAGE_POS, CAGE_NAMES, cageCenter, cageAt, HR, SAFE_GAP, WALL_MARGIN, WALL_X, WALL_Z, FACE_X, FACE_Z, clampN, r2, nullRay, rotXZ, SL_PLAT, SL_N, SL_STEP_D, SL_RISE, SL_FRONT, SL_BOX, SL_SP, SL_Y0, SL_YEND, SL_ENTRY_DROP, SL_AXIS_C, SL_CLIMB_C, SL_AXIS_CURVE, SL_OVH_Y, SL_HI_Y, SL_PTS, SL_SEGS, SL_POSTS, SL_ARMS, WHL, TRP, TRP_TWIN_LV, TRP_PAD_X, trampCap, trampPadX, TR_IN, TR_OUT, TR_CYC, TR_AIR, TR_H0, TR_HGAIN, TUN_PIV, TUN_PTS_C, TUN_AXIS_C, TUN_Y, TUN_EXT_MAX, TUN_Y_MAX, TUN_RISE, TUN_AIR_Y, TUN_HIGH_Y, TUN_OH_Y, TUN_FLOOR_END_Y, TUN_CONN_MIN, TUN_CONN_MAX, TUN_EXT_MOD, TUN_BR_MAX, TUN_BR_STUB, isJn, TUN_EXT_CODES, TUN_EXT_STEP, tunnelExtPrice, TUN_BASE_CTRL, tunEase, extPtsFrom, tunnelExtPts, _tunCtrl, tunnelCtrl, tunnelEndY, hasJunction, tunnelJunction, _brCtrl, branchCtrl, TUN_EXT_BONUS, TUN_CONN_PRICE, TUN_DROP_PRICE, TUN_DOCK_PRICE, TUN_DOCK_MAXD, TUN_DOCK_YMAX, TUN_DOCK_COS, TABLE_W, TABLE_D, TABLE_AX, TABLE_AZ, TUN_DROP_MULT, tunnelBonus, bridgeMouth, otherCage, tunnelDropInfo, CAGE_WALLS, WALL_SIDE, dockWhyMsg, tunnelDockInfo, hermiteOut, armFull, tunnelFull, BOT, NOZZLE_R, NOZZLE_Z, GAP_MIN, GAP_MAX, WALLS, WALL_NAMES, bottleRange, bottleFrame, PROP_TYPES, PROP_NAMES, PROP_ICONS, DEFAULT_PROP, defaultCageLayout, BRIDGE_SPEC, bridgeRange, BR_LX, BR_LZ, bridgeLocal, mkBridge, BRIDGES, refreshBridge, bridgesOpen, bridgeTo, neighborsOf, LAYOUT_KEY, LAYOUT, DER, VAL, OPEN, syncOpenBridges, bridgeIsOpen, TRAMP, EDITSTATE, layoutSubs, emitLayout, subscribeLayout, useLayoutVer, numOr, normProp, slideBox, slideDmin, snapSlide, flushPolicy, deriveCage, rebuildCage, saveLayoutNow, layoutSaveT, scheduleLayoutSave, touchCages, COL, collide, WP_OBST, WP_WALL, sdShape, NEAR, obstNear, obstDist, wallDist, spotOk, nearestFree, freeSpot, awayFrom, pathClear, escapeSpot, bottleStand, nozzleTipWorld, ownerName, shapeAABB, samplePts, MIN_GAP_HARD, MIN_GAP_SOFT, segDist3, TUN_CLASH, tunnelOutsideIssue, validateCage, getValidation, ownerIssues, layoutProblems, layoutPlace, setBridgeT, layoutNudge, fitInside, bottleBestS, layoutRotate, layoutReset, fitTrampoline, syncTrampoline, armOf, withArm, armCtrlOf, armEndY, armRes, armLabel, tryAddTunnelExt, connWhyMsg, exitBusy, tryConnectTunnel, tryAutoConnectTunnel, tunnelDropTarget, tryDropTunnel, tunnelDockTarget, tryDockTunnel, removeTunnelExt, TUN_PRESET_DISCOUNT, TUN_PRESETS, exitPrice, listPrice, presetPrice, tunnelValue, MIRROR, mirrorList, presetProp, tryApplyPreset, layoutResetCage, initLayout, spawnSpot }
