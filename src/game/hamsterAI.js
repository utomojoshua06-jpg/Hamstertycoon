import * as THREE from 'three'
import { SIP_THIRST, chaseBoost, wantsSeeds } from '../data/gameplay'
import { BRIDGES, DER, HR, TABLE_D, TABLE_W, WP_OBST, WP_WALL, bottleStand, bridgeTo, cageAt, cageCenter, catmull, freeSpot, nearestFree, neighborsOf, otherCage, trampCap } from './layout'
import { V, rnd } from '../core/util'

/* ============================ AI HAMSTER ============================ */
const wanderPlan = (k = 0) => {
  const C = cageCenter(k), p = freeSpot({ k }) // titik tujuan selalu divalidasi: di luar collider, jauh dari dinding
  return [
    { t: 'goto', x: C.x + p.x, z: C.z + p.z, spd: rnd(0.9, 1.5) },
    { t: 'wait', d: rnd(1, 3.5) },
  ]
}

// Kuaci terdekat yang belum diklaim DI KANDANG k (hamster tidak menembus kaca ke kandang lain)
function pickSeed(W, id, k) {
  const me = W.pos[id]
  let best = null, bd = 1e9
  W.seeds.forEach((s) => {
    if (W.claimed.has(s.id) || cageAt(s.x, s.z) !== k) return
    const d = Math.hypot(s.x - me.x, s.z - me.z)
    if (d < bd) { bd = d; best = s }
  })
  if (best) W.claimed.add(best.id)
  return best
}

// Hamster sakit hanya beristirahat; bayi belum boleh naik wahana (seperti proyek 2.5D)
const restPlan = () => [{ t: 'wait', d: rnd(4, 8) }]

// Dua langkah masuk terowongan lantai kandang k lewat kurva c: ke titik 1,1 unit di depan mulut, lalu masuk mulut
function tunnelEntry(k, c) {
  const C = cageCenter(k), st = c.getPointAt(0), tg = c.getTangentAt(0)
  // Titik depan mulut terowongan: 1,1 unit sebelum mulut (searah sumbu), divalidasi di luar semua collider & jauh dari dinding
  const fr = nearestFree(st.x - C.x - tg.x * 1.1, st.z - C.z - tg.z * 1.1, { obst: WP_OBST, wall: WP_WALL, k })
  return [{ t: 'goto', x: C.x + fr.x, z: C.z + fr.z, spd: 1.8 }, { t: 'goto', x: st.x, z: st.z, spd: 1.8, ok: 'tunnel' }]
}
// Lanjutan setelah melintasi terowongan yang UJUNGNYA tersambung ke lubang kaca `tc.id`: menyeberang ke kandang tetangga
// (lalu, bila terowongan kandang itu juga tersambung ke lubang yang sama, lanjut lewat terowongannya), atau jalan balik lewat terowongan yang sama
// Langkah berjalan dari ujung terowongan kandang j yang tersambung ke lubang `bid` (jalur utama atau cabang) keluar menuju mulut A; [] bila tak ada
function intoTunnelSteps(j, bid) {
  const Dj = DER[j]
  if (Dj.tunConn && Dj.tunConn.ok && Dj.tunConn.id === bid) return [{ t: 'curve', c: Dj.TUN_B, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }]
  if (Dj.tunBr && Dj.tunBr.conn && Dj.tunBr.conn.ok && Dj.tunBr.conn.id === bid) return [{ t: 'curve', c: Dj.TUNB_B, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }, { t: 'curve', c: Dj.TUN_PRE_B, spd: 1.5, ok: 'tunnel' }]
  return []
}
function connTail(k, W, tc, cross, arm = 'm') {
  const j = otherCage(tc.id, k)
  const canCross = j != null && neighborsOf(k, W.cageCount, W.bridges).includes(j)
  if (canCross && (cross || Math.random() < 0.6)) {
    const br = bridgeTo(k, j)
    return [{ t: 'curve', c: br.curve, spd: 1.5, cage: j }, ...intoTunnelSteps(j, tc.id)]
  }
  return arm === 'b'
    ? [{ t: 'curve', c: DER[k].TUNB_B, spd: 1.5, ok: 'tunnel' }, { t: 'curve', c: DER[k].TUN_PRE_B, spd: 1.5, ok: 'tunnel' }]
    : [{ t: 'curve', c: DER[k].TUN_B, spd: 1.5, ok: 'tunnel' }]
}
// Pindah kandang: jalan ke mulut terowongan penghubung, lintasi kurva, lalu `cage` hamster diperbarui
function switchPlan(W, k, to) {
  const nb = neighborsOf(k, W.cageCount, W.bridges)
  if (!nb.length) return wanderPlan(k)
  const j = to != null && nb.includes(to) ? to : nb[Math.floor(Math.random() * nb.length)]
  const br = bridgeTo(k, j)
  const bid = BRIDGES.find((b) => (b.a === k && b.b === j) || (b.a === j && b.b === k)).id
  const tc = DER[k].tunConn, tcb = DER[k].tunBr && DER[k].tunBr.conn
  if (tc && tc.ok && tc.id === bid) { // lubang ini tertutup ujung terowongan lantai: menyeberang lewat terowongan itu
    const viaJ = !!DER[k].tunJ
    return [...tunnelEntry(k, DER[k].TUN_F),
      ...(viaJ ? [{ t: 'curve', c: DER[k].TUN_PRE, spd: 1.5, ok: 'tunnel' }, { t: 'curve', c: DER[k].TUN_POST, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }] : [{ t: 'curve', c: DER[k].TUN_F, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }]),
      ...connTail(k, W, tc, true), { t: 'wait', d: rnd(0.4, 1.2) }]
  }
  if (tcb && tcb.ok && tcb.id === bid) { // lubang ini tertutup ujung CABANG: masuk lewat mulut A, belok di simpangan T, menyeberang
    return [...tunnelEntry(k, DER[k].TUN_PRE), { t: 'curve', c: DER[k].TUN_PRE, spd: 1.5, ok: 'tunnel' }, { t: 'curve', c: DER[k].TUNB_F, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }, ...connTail(k, W, tcb, true, 'b'), { t: 'wait', d: rnd(0.4, 1.2) }]
  }
  // Titik depan mulut terowongan: 1 unit ke arah dalam kandang, divalidasi, baru kemudian masuk ke mulut
  const C = cageCenter(k), mx = br.mouth.x - C.x, mz = br.mouth.z - C.z, ml = Math.hypot(mx, mz) || 1
  const fr = nearestFree(mx - (mx / ml) * 1.0, mz - (mz / ml) * 1.0, { obst: WP_OBST, wall: HR + 0.3, k })
  return [
    { t: 'goto', x: C.x + fr.x, z: C.z + fr.z, spd: 1.8 },
    { t: 'goto', x: br.mouth.x, z: br.mouth.z, spd: 1.8 },
    { t: 'curve', c: br.curve, spd: 1.5, cage: j },
    ...intoTunnelSteps(j, bid), // kandang tujuan punya terowongan (utama/cabang) yang tersambung ke lubang ini: hamster muncul di dalam ujungnya, jadi lanjut berjalan keluar lewat terowongan
    { t: 'wait', d: rnd(0.4, 1.2) },
  ]
}

// Ujung jatuhan: dari ujung pipa di udara, hamster meluncur/jatuh (kecepatan bertambah) ke lantai kosong terdekat di kandang tujuan `dr.j`, lalu `cage` berpindah.
function dropTail(CV, dr, from) {
  const Pe = (from || CV.TUN_F).getPointAt(1), Cj = cageCenter(dr.j)
  const hx = dr.wall ? Pe.x + dr.nin[0] * 1.5 : Pe.x, hz = dr.wall ? Pe.z + dr.nin[1] * 1.5 : Pe.z // tempelan kaca: mendarat sedikit masuk dari dinding
  const L = nearestFree(hx - Cj.x, hz - Cj.z, { obst: WP_OBST, wall: WP_WALL, k: dr.j }) // lantai kosong di kandang tujuan
  const lx = Cj.x + L.x, lz = Cj.z + L.z, pts = []
  for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push(V(Pe.x + (lx - Pe.x) * u, Math.max(0, Pe.y * (1 - u * u)), Pe.z + (lz - Pe.z) * u)) }
  pts[8].y = 0
  const high = Pe.y > 1.5 // dari ketinggian: meluncur/jatuh; dari lantai: berjalan biasa
  return [{ t: 'curve', c: catmull(pts), spd: high ? 2.4 : 1.6, drop: high, reward: 'drop', cage: dr.j }]
}

function buildPlan(type, W, id) {
  const me = W.ham[id]
  const k = W.cageOf[id] ?? 0
  const C = cageCenter(k), CV = DER[k]
  const isRide = type === 'slide' || type === 'wheel' || type === 'tunnel' || type === 'trampoline' || type === 'ferris' || type === 'coaster' || type === 'bump'
  if (me && isRide && me.isSick) return restPlan()
  if (me && isRide && me.stage === 'baby') return wanderPlan(k)
  if (type === 'ferris' || type === 'coaster' || type === 'bump') return skyPick(W, type, id) >= 0 ? [{ t: 'ferris', ride: type }] : wanderPlan(k) // belum dibeli / slot penuh
  if (type === 'switchCage') return switchPlan(W, k)
  if (type === 'drink' || type === 'dry') {
    // Jalan ke depan pipa botol minum kandang sendiri. 'dry' = botol kosong: hamster hanya menengok lalu kecewa
    const B = bottleStand(k)
    const go = { t: 'goto', x: B.x, z: B.z, spd: 1.8, ok: 'bottle' }
    if (type === 'dry') return [go, { t: 'wait', d: 1.8, say: '🥵', ok: 'bottle' }]
    const n = THREE.MathUtils.clamp(Math.ceil(((me ? me.thirst ?? 60 : 60) - 6) / SIP_THIRST), 1, 7)
    return [go, { t: 'drink', n, ok: 'bottle', sx: B.x, sz: B.z, yaw: B.yaw }]
  }
  if (type === 'slide') {
    const base = CV.CLIMB.getPointAt(0) // dasar tangga mengikuti posisi & rotasi perosotan terbaru; sama dengan titik awal kurva sehingga tidak ada lompatan
    return [
      { t: 'goto', x: base.x, z: base.z, spd: 2, ok: 'slide' },
      { t: 'curve', c: CV.CLIMB, spd: 1.1 },
      { t: 'curve', c: CV.SLIDE, spd: 2.2, slide: true, reward: 'slide' },
      { t: 'wait', d: 0.8 },
    ]
  }
  if (type === 'wheel') {
    if (W.wheels[k].occ && W.wheels[k].occ !== id) return wanderPlan(k)
    const wd = DER[k].wheel // pusat, sisi masuk & keluar roda dihitung dari posisi + rotasi roda terbaru
    const wIn = nearestFree(wd.inL.x, wd.inL.z, { obst: WP_OBST, wall: WP_WALL, k })   // pendekat roda (divalidasi)
    const wOut = nearestFree(wd.outL.x, wd.outL.z, { obst: WP_OBST, wall: WP_WALL, k }) // keluar roda (divalidasi)
    return [
      { t: 'goto', x: C.x + wIn.x, z: C.z + wIn.z, spd: 1.8 },
      { t: 'goto', x: wd.x, z: wd.z, spd: 1.2, ok: 'wheel' },
      { t: 'wheel', d: rnd(7, 10) },
      { t: 'goto', x: C.x + wOut.x, z: C.z + wOut.z, spd: 1.3, ok: 'wheel' },
      { t: 'wait', d: 1 },
    ]
  }
  if (type === 'trampoline') {
    if (!W.hasTrampoline || !CV.trampoline) return wanderPlan(k) // belum dibeli
    // kapasitas = jumlah matras (Lv. 1–3: 1, Lv. 4–5: 2): pilih matras yang masih kosong; bila semua terisi, hamster berjalan-jalan dulu
    const hp = W.pos[id], slot = pickTrampSlot(W, k, id, hp)
    if (slot < 0) return wanderPlan(k)
    const { pIn, pOut } = trampRoute(k, slot, hp) // sisi masuk = sisi terdekat dari hamster, sisi keluar = seberangnya (keduanya sudah divalidasi bebas halangan)
    return [
      { t: 'goto', x: pIn.x, z: pIn.z, spd: 1.8 },
      { t: 'trampoline', slot, n: 3 + Math.floor(Math.random() * 2), ox: pOut.x, oz: pOut.z, ok: 'trampoline' }, // 3–4 pantulan per sesi di matras `slot`
      { t: 'wait', d: 1 },
    ]
  }
  if (type === 'tunnel') {
    const te = CV.tunEnd || { low: true }
    // ujung tersambung ke lubang kaca / jatuhan / tempelan kaca ke kandang lain yang sudah terbuka (satu per lengan)
    const exitOf = (cn, dp, dk) => ({ tc: cn && cn.ok ? cn : null, dr: dp && dp.ok && dp.j < W.cageCount ? dp : dk && dk.ok && dk.j < W.cageCount ? { ...dk, wall: true } : null })
    const arms = [{ ...exitOf(CV.tunConn, CV.tunDrop, CV.tunDock), br: false }]
    if (CV.tunJ && CV.tunBr) arms.push({ ...exitOf(CV.tunBr.conn, CV.tunBr.drop, CV.tunBr.dock), br: true })
    const good = arms.filter((a) => a.tc || a.dr)
    const pool = good.length ? good : arms // di simpangan T hamster memilih jalur; jalur yang punya jalan keluar diutamakan
    const arm = pool[Math.floor(Math.random() * pool.length)]
    if (arm.br) { // masuk lewat mulut A, lewati simpangan, belok ke cabang
      return [
        ...tunnelEntry(k, CV.TUN_PRE),
        { t: 'curve', c: CV.TUN_PRE, spd: 1.5, ok: 'tunnel' },
        { t: 'curve', c: CV.TUNB_F, spd: 1.5, reward: 'tunnel', ok: 'tunnel' },
        ...(arm.tc ? connTail(k, W, arm.tc, false, 'b') : arm.dr ? dropTail(CV, arm.dr, CV.TUNB_F)
          : [{ t: 'curve', c: CV.TUNB_B, spd: 1.5, ok: 'tunnel' }, { t: 'curve', c: CV.TUN_PRE_B, spd: 1.5, ok: 'tunnel' }]), // buntu: balik lewat jalur yang sama
        { t: 'wait', d: 1 },
      ]
    }
    const { tc, dr } = arm
    const c = tc || dr || !te.low || Math.random() < 0.5 ? CV.TUN_F : CV.TUN_B // ujung yang melayang tidak bisa dimasuki dari lantai: hanya mulut A
    const viaJ = CV.tunJ && c === CV.TUN_F // jalur utama melewati simpangan T (hamster "memilih" lurus)
    return [
      ...tunnelEntry(k, c),
      ...(viaJ ? [{ t: 'curve', c: CV.TUN_PRE, spd: 1.5, ok: 'tunnel' }, { t: 'curve', c: CV.TUN_POST, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }]
        : [{ t: 'curve', c, spd: 1.5, reward: 'tunnel', ok: 'tunnel' }]),
      ...(tc ? connTail(k, W, tc, false) : dr ? dropTail(CV, dr) : !te.low ? [{ t: 'curve', c: CV.TUN_B, spd: 1.5, ok: 'tunnel' }] : []), // buntu di udara: balik lewat jalur yang sama
      { t: 'wait', d: 1 },
    ]
  }
  if (type === 'seeds') {
    if (me && !wantsSeeds(me)) return wanderPlan(k) // kenyang >= 95 (bukan Rakus): abaikan kuaci
    const sd = pickSeed(W, id, k)
    // Hamster lapar atau berkepribadian Rakus berlari lebih kencang mengejar kuaci
    if (sd) return [{ t: 'goto', x: sd.x, z: sd.z, spd: 2.2 * chaseBoost(me), seed: sd.id }, { t: 'eat', id: sd.id }]
    // Tidak ada kuaci tersisa di kandang ini: hamster tidak menyeberang demi kuaci kandang lain
  }
  return wanderPlan(k)
}

const freeWheel = (W, id) => W.wheels.forEach((w) => { if (w.occ === id) w.occ = null })
const freeTramp = (W, id) => W.trampolines.forEach((t) => t.slots.forEach((s) => { if (s.occ === id) { s.occ = null; s.dip = 0 } }))

// ---- Slot matras trampolin: kapasitas = jumlah pad pada rakitan saat ini (Lv. 1–3 = 1, Lv. 4–5 = 2 / angka 8) ----
const trampCapOf = (W, k) => {
  const pads = DER[k] && DER[k].trampoline && DER[k].trampoline.pads
  return pads ? Math.min(pads.length, trampCap((W.levels && W.levels.trampoline) || 1)) : 0
}
const trampSlotFree = (W, k, i, id) => { const s = W.trampolines[k].slots[i]; return !!s && (!s.occ || s.occ === id) }
// Matras kosong terdekat dari hamster (-1 bila semua matras sesuai kapasitas sedang terisi hamster lain)
function pickTrampSlot(W, k, id, hp) {
  const C = cageCenter(k), pads = DER[k].trampoline ? DER[k].trampoline.pads : [], cap = trampCapOf(W, k)
  let best = -1, bd = Infinity
  for (let i = 0; i < cap; i++) {
    if (!trampSlotFree(W, k, i, id)) continue
    const p = pads[i]
    const d = hp ? Math.min(Math.hypot(hp.x - (C.x + p.inL.x), hp.z - (C.z + p.inL.z)), Math.hypot(hp.x - (C.x + p.outL.x), hp.z - (C.z + p.outL.z))) : i
    if (d < bd) { bd = d; best = i }
  }
  return best
}
// Titik masuk (terdekat dari hamster) & keluar (seberangnya) untuk matras terpilih, sudah divalidasi bebas halangan
function trampRoute(k, slot, hp) {
  const C = cageCenter(k), td = DER[k].trampoline.pads[slot]
  const dA = hp ? Math.hypot(hp.x - (C.x + td.inL.x), hp.z - (C.z + td.inL.z)) : 0
  const dB = hp ? Math.hypot(hp.x - (C.x + td.outL.x), hp.z - (C.z + td.outL.z)) : 1
  const [sIn, sOut] = dA <= dB ? [td.inL, td.outL] : [td.outL, td.inL]
  const pIn = nearestFree(sIn.x, sIn.z, { obst: WP_OBST, wall: WP_WALL, k })
  const pOut = nearestFree(sOut.x, sOut.z, { obst: WP_OBST, wall: WP_WALL, k })
  return { pIn: { x: C.x + pIn.x, z: C.z + pIn.z }, pOut: { x: C.x + pOut.x, z: C.z + pOut.z } }
}


/* ======================= BIANGLALA (di luar kandang) =======================
   Berdiri di belakang meja kandang, dipakai bersama oleh semua kandang. Hamster TIDAK berjalan ke sana: balon udara menjemput
   hamster di tempatnya berdiri (tanpa menyentuh tata letak kandang), menerbangkannya ke sebuah gondola, lalu mengantarnya pulang.
   Semua posisi gondola adalah fungsi murni dari waktu bianglala world.current.ferris.t, jadi hamster bisa menghitung titik
   pendaratan di gondola bergerak sebelum tiba. Aksi hamster: { t: 'ferris', st: 'up' | 'fly1' | 'ride' | 'fly2' | 'down' }. */
const FW = {
  CX: 0, CZ: -(TABLE_D / 2 + 5.5), // pusat poros (platform menyambung di belakang tepi meja)
  R: 5.2, HUBY: 6.6, N: 6,          // radius, tinggi poros, jumlah gondola
  PERIOD: 28,                       // detik per putaran penuh
  SEAT_DY: -1.35,                   // lantai gondola terhadap titik gantung
  UP: 1.1, FLY_Y: 8.5, RIDE: 18,    // detik naik/turun, tinggi terbang, lama di gondola
}
const ferrisAngle = (i, T) => (i * 2 * Math.PI) / FW.N + (2 * Math.PI * T) / FW.PERIOD
// Titik lantai gondola i (tempat hamster berdiri) pada waktu bianglala T; `out` = Vector3 hasil
const ferrisSeat = (i, T, out) => {
  const a = ferrisAngle(i, T)
  return out.set(FW.CX + FW.R * Math.cos(a), FW.HUBY + FW.R * Math.sin(a) + FW.SEAT_DY, FW.CZ)
}
const FV = new THREE.Vector3()
const ferrisPick = (W, id) => { // gondola kosong acak (-1 bila semua terisi / bianglala belum dibeli)
  if (!W.ferris) return -1
  const free = []
  W.ferris.slots.forEach((sl, i) => { if (!sl.occ || sl.occ === id) free.push(i) })
  return free.length ? free[Math.floor(Math.random() * free.length)] : -1
}
const freeFerris = (W, id) => { for (const k of ['ferris', 'coaster', 'bump']) if (W[k]) W[k].slots.forEach((sl) => { if (sl.occ === id) { sl.occ = null; sl.riding = false } }) } // lepas slot hamster di SEMUA wahana langit
const flightTime = (a, b) => THREE.MathUtils.clamp(a.distanceTo(b) / 7, 2.4, 7.5)
// Jalur terbang lengkung: toWheel=true -> menukik dari atas ke gondola; false -> naik dari gondola lalu menuju titik pendaratan
const ferryCurve = (p0, p3, toWheel) => (toWheel
  ? new THREE.CubicBezierCurve3(p0, p0.clone().lerp(p3, 0.3).add(V(0, 1.5, 0)), V(p3.x, p3.y + 2.2, p3.z + 3), p3)
  : new THREE.CubicBezierCurve3(p0, V(p0.x, p0.y + 2.2, p0.z + 3), p3.clone().lerp(p0, 0.3).add(V(0, 1.5, 0)), p3))


/* ============================= JET COASTER (di sisi kanan meja) =============================
   Sama seperti bianglala: hamster dijemput balon udara, terbang ke sebuah KERETA, berkeliling lintasan, lalu diantar pulang.
   Posisi kereta = fungsi murni dari waktu world.current.coaster.t (kecepatan melambat di puncak, melaju di turunan). */
const JC = {
  CX: TABLE_W / 2 + 11, CZ: 0, // pusat platform (menyambung di sisi kanan tepi meja)
  N: 4, PERIOD: 18,            // jumlah kereta, detik per putaran
  RIDE: 24,                    // lama hamster di kereta (±1,3 putaran)
  SEAT_DY: 0.32,               // lantai kereta di atas rel
}
// Titik kendali lintasan (x, y, z lokal terhadap pusat platform); kurva tertutup & mulus
const JC_PTS = [[6.5, 1.2, 8], [7, 1.2, 0], [6, 4, -7], [2, 9, -10], [-3, 3, -9], [-7, 1.5, -4], [-6, 6, 2], [-3, 2, 7], [0.5, 5, 9]]
const JC_CURVE = new THREE.CatmullRomCurve3(JC_PTS.map(([x, y, z]) => new THREE.Vector3(JC.CX + x, y, JC.CZ + z)), true, 'centripetal')
JC_CURVE.arcLengthDivisions = 600
// Parameter lintasan kereta i pada waktu T (0..1); kecepatan bergelombang agar melambat menaiki bukit (puncak ±u 0,35)
const jetU = (i, T) => {
  const tau = (((T / JC.PERIOD + i / JC.N) % 1) + 1) % 1
  return (((tau + (0.35 / (2 * Math.PI)) * Math.sin(2 * Math.PI * (tau + 0.15))) % 1) + 1) % 1
}
const coasterSeat = (i, T, out) => { JC_CURVE.getPointAt(jetU(i, T), out); out.y += JC.SEAT_DY; return out }
const FV2 = new THREE.Vector3()
const coasterYaw = (i, T) => { // arah hadap kereta (searah lintasan)
  const a = coasterSeat(i, T, FV), b = coasterSeat(i, T + 0.15, FV2)
  return Math.atan2(b.x - a.x, b.z - a.z)
}
/* ===================== MOBIL TABRAK (di sisi kiri meja) =====================
   6 mobil di arena datar. Hamster dijemput balon dan mendarat di mobil yang PARKIR di dalam arena (posisi tetap, jadi titik
   pendaratan tidak perlu diprediksi). Begitu hamster duduk (slot.riding = true) mobil melaju acak, memantul di pagar dan
   saling bertabrakan; selesai main mobil otomatis kembali ke sudut parkirnya. Mobil parkir tidak bergerak (massa tak hingga).
   bumpStep() adalah satu-satunya penulis posisi mobil; hamster hanya membaca world.current.bump.cars[slot]. */
const BC = {
  CX: -(TABLE_W / 2 + 11), CZ: 0, // pusat platform (menyambung di sisi kiri tepi meja)
  XM: 8, ZM: 6.5,                 // setengah lebar / dalam lantai arena
  R: 0.9, N: 6, SPEED: 3.2,       // radius mobil, jumlah mobil (= jumlah tempat parkir), kecepatan jelajah
  RIDE: 22,                       // lama hamster di mobil
  FLOOR_Y: -0.15, SEAT_Y: 0.35,   // tinggi lantai arena & tempat hamster berdiri di mobil
}
// Tempat parkir 3 satuan dari pagar (>= 3 radius mobil): mobil yang melaju masih bisa lewat di antara pagar & mobil parkir, jadi tidak ada
// 'kantong' sempit tempat mobil terjepit mobil parkir yang diam. 4 titik dalam + tengah sisi depan & belakang, menghadap tengah.
const BC_PARK = [[-1, 1], [1, 1], [-1, -1], [1, -1], [0, 1], [0, -1]].map(([sx, sz]) => ({
  x: BC.CX + sx * (BC.XM - 3), z: BC.CZ + sz * (BC.ZM - 3), yaw: Math.atan2(-sx, -sz),
}))
const bumpInit = () => ({
  t: 0, bumps: 0,
  slots: BC_PARK.map(() => ({ occ: null, riding: false, ready: true })),
  cars: BC_PARK.map((p) => ({ x: p.x, z: p.z, vx: 0, vz: 0, yaw: p.yaw, ang: 0, mode: 'parked', turnT: 0, retT: 0, jig: 0 })),
})
const angWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
function bumpStep(F, dtRaw) {
  const dt = Math.min(dtRaw, 0.05), { R, SPEED } = BC
  const minX = BC.CX - BC.XM + R, maxX = BC.CX + BC.XM - R, minZ = BC.CZ - BC.ZM + R, maxZ = BC.CZ + BC.ZM - R
  F.cars.forEach((c, i) => {
    const sl = F.slots[i], pk = BC_PARK[i]
    if (sl.riding && c.mode !== 'drive') { c.mode = 'drive'; c.turnT = 0.6; c.ang = Math.atan2(BC.CZ - c.z, BC.CX - c.x) } // mulai melaju ke tengah
    else if (!sl.riding && c.mode === 'drive') { c.mode = 'return'; c.retT = 0 }
    c.jig = Math.max(0, c.jig - dt)
    if (c.mode === 'parked') return
    if (c.mode === 'drive') {
      c.turnT -= dt
      if (c.turnT <= 0) { c.turnT = 0.8 + Math.random() * 1.4; c.ang += (Math.random() - 0.5) * 1.8 } // belok acak
      const k = Math.min(1, dt * 2.5)
      c.vx += (Math.cos(c.ang) * SPEED - c.vx) * k
      c.vz += (Math.sin(c.ang) * SPEED - c.vz) * k
    } else { // 'return': kembali ke sudut parkir, melambat saat mendekat
      c.retT += dt
      const dx = pk.x - c.x, dz = pk.z - c.z, d = Math.hypot(dx, dz)
      if (d < 0.15 || c.retT > 10) { c.x = pk.x; c.z = pk.z; c.vx = 0; c.vz = 0; c.mode = 'parked'; return } // sampai (atau batas waktu: pasang paksa)
      const sp = Math.min(SPEED, 0.6 + d * 1.4), k = Math.min(1, dt * 3)
      c.vx += ((dx / d) * sp - c.vx) * k
      c.vz += ((dz / d) * sp - c.vz) * k
    }
    c.x += c.vx * dt; c.z += c.vz * dt
  })
  // 3 putaran penyelesaian: tabrakan antar mobil lalu pantulan pagar (agar tidak ada mobil terdorong menembus mobil lain / pagar)
  for (let it = 0; it < 3; it++) {
    for (let i = 0; i < BC.N; i++) for (let j = i + 1; j < BC.N; j++) { // lingkaran, pantulan penuh; mobil parkir diam
      const a = F.cars[i], b = F.cars[j], ma = a.mode !== 'parked' ? 1 : 0, mb = b.mode !== 'parked' ? 1 : 0
      if (!ma && !mb) continue
      let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
      if (d >= 2 * R) continue
      if (d < 1e-4) { dx = 1; dz = 0; d = 1e-4 } // menumpuk persis: dorong ke arah x
      const nx = dx / d, nz = dz / d, ov = 2 * R - d, ms = ma + mb
      a.x -= (nx * ov * ma) / ms; a.z -= (nz * ov * ma) / ms
      b.x += (nx * ov * mb) / ms; b.z += (nz * ov * mb) / ms
      const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz // > 0: saling mendekat
      if (rv > 0) {
        const imp = (2 * rv) / ms
        a.vx -= imp * ma * nx; a.vz -= imp * ma * nz
        b.vx += imp * mb * nx; b.vz += imp * mb * nz
        a.ang = Math.atan2(a.vz, a.vx); b.ang = Math.atan2(b.vz, b.vx)
        a.jig = b.jig = 0.35
        if (rv > 1.2 && it === 0) F.bumps++
      }
    }
    F.cars.forEach((c) => { // pantul di pagar
      if (c.mode === 'parked') return
      let hit = false
      if (c.x < minX) { c.x = minX; if (c.vx < 0) { c.vx *= -0.85; hit = true } }
      if (c.x > maxX) { c.x = maxX; if (c.vx > 0) { c.vx *= -0.85; hit = true } }
      if (c.z < minZ) { c.z = minZ; if (c.vz < 0) { c.vz *= -0.85; hit = true } }
      if (c.z > maxZ) { c.z = maxZ; if (c.vz > 0) { c.vz *= -0.85; hit = true } }
      if (hit) { c.ang = Math.atan2(c.vz, c.vx); c.jig = 0.25 }
    })
  }
  F.cars.forEach((c, i) => {
    if (c.mode !== 'parked') {
      const sp = Math.hypot(c.vx, c.vz)
      if (sp > SPEED * 1.5) { c.vx *= (SPEED * 1.5) / sp; c.vz *= (SPEED * 1.5) / sp } // batas kecepatan setelah tabrakan beruntun
      if (sp > 0.35) c.yaw += angWrap(Math.atan2(c.vx, c.vz) - c.yaw) * Math.min(1, dt * 7)
    } else c.yaw += angWrap(BC_PARK[i].yaw - c.yaw) * Math.min(1, dt * 6)
    F.slots[i].ready = c.mode === 'parked' // hanya mobil yang sudah parkir boleh dipesan hamster berikutnya
  })
}
const bumpSeat = (i, T, out, F) => out.set(F.cars[i].x, BC.SEAT_Y, F.cars[i].z)
const bumpYaw = (i, T, F) => F.cars[i].yaw
// Wahana "langit" (dijemput balon): bianglala, jet coaster & mobil tabrak berbagi alur aksi { t: 'ferris', ride: 'ferris' | 'coaster' }
const SKY = {
  ferris:  { N: FW.N, ride: FW.RIDE, seat: ferrisSeat, yaw: () => 0 },
  coaster: { N: JC.N, ride: JC.RIDE, seat: coasterSeat, yaw: coasterYaw },
  bump:    { N: BC.N, ride: BC.RIDE, seat: bumpSeat, yaw: bumpYaw }, // seat/yaw menerima state wahana (F) sebagai argumen terakhir
}
const skyOwned = (W, kind) => (kind === 'coaster' ? !!W.hasCoaster : kind === 'bump' ? !!W.hasBump : !!W.hasFerris)
const skyPick = (W, kind, id) => { // slot kosong acak pada wahana `kind` (-1 bila penuh / belum dibeli)
  const R = W[kind]
  if (!R || !skyOwned(W, kind)) return -1
  const free = []
  R.slots.forEach((sl, i) => { if ((!sl.occ || sl.occ === id) && sl.ready !== false) free.push(i) }) // ready=false: mobil belum kembali parkir
  return free.length ? free[Math.floor(Math.random() * free.length)] : -1
}

export { wanderPlan, pickSeed, restPlan, tunnelEntry, intoTunnelSteps, connTail, switchPlan, dropTail, buildPlan, freeWheel, freeTramp, trampCapOf, trampSlotFree, pickTrampSlot, trampRoute, FW, ferrisAngle, ferrisSeat, FV, ferrisPick, freeFerris, flightTime, ferryCurve, JC, JC_PTS, JC_CURVE, jetU, coasterSeat, FV2, coasterYaw, BC, BC_PARK, bumpInit, angWrap, bumpStep, bumpSeat, bumpYaw, SKY, skyOwned, skyPick }
