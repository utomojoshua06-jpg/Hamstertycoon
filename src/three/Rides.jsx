import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { BRIDGES, CAGE_D, CAGE_W, DER, EDITSTATE, FLOOR_Y, LAYOUT, SL_ARMS, SL_AXIS_CURVE, SL_BOX, SL_FRONT, SL_N, SL_PLAT, SL_POSTS, SL_RISE, SL_SP, SL_STEP_D, TRP, TRP_PAD_X, TRP_TWIN_LV, TUN_AXIS_C, TUN_BASE_CTRL, TUN_EXT_MOD, TUN_Y, WALLS, WHL, bottleFrame, cageCenter, catmull, clampN, getValidation, layoutPlace, nullRay, ownerIssues, setBridgeT, tunnelFull, tunnelJunction, useLayoutVer } from '../game/layout'
import { wood } from './Cage'
import { V } from '../core/util'

/* ====================== PEROSOTAN + TANGGA ========================== */
// Geometri KANONIK (pivot = pusat platform). Posisi/rotasi dipasang oleh <PropFrame> dari LAYOUT.
function SlideSet() {
  // Segmen tabung sebanding panjang kurva (±12 per unit) supaya lengkung spiral tetap mulus
  const tube = useMemo(() => new THREE.TubeGeometry(SL_AXIS_CURVE, Math.round(SL_AXIS_CURVE.getLength() * 12), 0.55, 24, false), [])
  useEffect(() => () => tube.dispose(), [tube])
  const PZ = (SL_BOX.z0 + 0.8875) / 2 // platform: z -0,8875..0,8875 (menyambung ke anak tangga terakhir)
  const LEG_H = SL_PLAT - 0.27 // dasar kaki tepat di lantai (y = FLOOR_Y); ujung atas masuk sedikit ke papan platform (bawah platform y = SL_PLAT - 0,3)
  const col = SL_SP
  return (
    <group>
      {Array.from({ length: SL_N }, (_, i) => {
        const h = (i + 1) * SL_RISE
        return (
          <mesh key={i} position={[0, FLOOR_Y + h / 2, SL_FRONT - SL_STEP_D / 2 - i * SL_STEP_D]} castShadow receiveShadow>
            <boxGeometry args={[1.6, h, SL_STEP_D]} />
            <meshStandardMaterial color="#d9a066" roughness={0.75} />
          </mesh>
        )
      })}
      <mesh position={[0, SL_PLAT - 0.15, PZ]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.3, 1.775]} />
        <meshStandardMaterial color="#c08a54" roughness={0.7} />
      </mesh>
      {/* kaki penyangga: 4 sudut, sisi kiri rata dengan tepi platform, menapak lantai */}
      {[-0.68, 0.68].flatMap((x) => [-0.7675, 0.7675].map((z) => (
        <mesh key={`${x}_${z}`} position={[x, FLOOR_Y + LEG_H / 2, z]} castShadow>
          <boxGeometry args={[0.24, LEG_H, 0.24]} />{wood}
        </mesh>
      )))}
      {/* tiang tengah spiral & tiang penyangga lajur lurus: tiang kayu + tapak kecil di lantai */}
      {SL_POSTS.map((ps, i) => (
        <group key={i} position={[ps.x, 0, ps.z]}>
          <mesh position={[0, FLOOR_Y + ps.h / 2, 0]} castShadow>
            <cylinderGeometry args={[ps.r, ps.r, ps.h, 14]} />{wood}
          </mesh>
          <mesh position={[0, FLOOR_Y + 0.025, 0]} receiveShadow>
            <cylinderGeometry args={[ps.r * 2.2, ps.r * 2.2, 0.05, 20]} />
            <meshStandardMaterial color="#c08a54" roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* lengan kayu: dari tiang tengah ke dasar tabung (menyangga tiap putaran spiral) */}
      {SL_ARMS.map((a, i) => {
        const dx = a.x - col.cx, dz = a.z - col.cz, d = Math.hypot(dx, dz), L = d - 0.17
        return (
          <mesh key={i} position={[col.cx + dx * (0.17 + L / 2) / d, a.y, col.cz + dz * (0.17 + L / 2) / d]} rotation={[0, -Math.atan2(dz, dx), Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, L, 8]} />{wood}
          </mesh>
        )
      })}
      <mesh geometry={tube}>
        <meshPhysicalMaterial
          color="#bfe3ff"
          transparent
          opacity={0.35}
          roughness={0.05}
          clearcoat={1}
          iridescence={1}
          iridescenceIOR={1.6}
          iridescenceThicknessMinimum={200}
          iridescenceThicknessMaximum={700}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

/* ============================== RODA ================================ */
function Wheel({ world, idx = 0 }) {
  const spin = useRef()
  const sp = useRef(0)
  useFrame((_, dt) => {
    const occ = world.current.wheels[idx].occ
    sp.current = THREE.MathUtils.damp(sp.current, occ ? 4.2 : 0, 2.5, Math.min(dt, 0.05))
    spin.current.rotation.x += sp.current * Math.min(dt, 0.05)
  })
  const gold = <meshStandardMaterial color="#f2b632" metalness={0.9} roughness={0.25} />
  const R = WHL.R
  return (
    <group position={[0, 1.45, 0]}>
      <group ref={spin}>
        {[-0.7, 0.7].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[R, 0.05, 12, 48]} />{gold}
          </mesh>
        ))}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R, R, 1.4, 48, 1, true]} />
          <meshPhysicalMaterial color="#cfe8ff" transparent opacity={0.12} roughness={0.05}
            side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2
          return (
            <mesh key={i} position={[0, Math.cos(a) * R, Math.sin(a) * R]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.03, 0.03, 1.4, 8]} />{gold}
            </mesh>
          )
        })}
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0.7, 0, 0]} rotation={[(i * Math.PI) / 3, 0, 0]}>
            <boxGeometry args={[0.04, R * 2, 0.04]} />{gold}
          </mesh>
        ))}
      </group>
      {/* penyangga di sisi kanan, sisi kiri terbuka untuk masuk */}
      <mesh position={[5.3 - 4.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.06, 0.06, 0.5, 12]} />{gold}
      </mesh>
      <mesh position={[0.95, -0.725, 0]} castShadow><boxGeometry args={[0.12, 1.45, 0.12]} />{wood}</mesh>
      <mesh position={[0.95, -1.4, 0]} castShadow><boxGeometry args={[0.5, 0.1, 1.6]} />{wood}</mesh>
    </group>
  )
}



/* ============================ TRAMPOLIN ============================== */
// <TrampolinePad>: satu matras = rangka cincin + bantalan, 6 kaki pendek, 20 pegas, dan matras elastis (lathe berlapis cincin) yang melesak ke bawah.
// Kedalaman lesakan dibaca dari world.current.trampolines[idx].slots[slot].dip (0..1) yang ditulis <Hamster> saat mendarat; tiap pad melesak sendiri-sendiri.
// Hamster memakai rumus tinggi yang sama, jadi kaki hamster selalu menapak di permukaan matras.
// <Trampoline>: Lv. 1–3 = 1 pad di pusat; Lv. 4–5 = dua pad kembar (±TRP_PAD_X) + <TrampolineNeck> (leher jembatan) = angka 8 (∞).
const TRP_RINGS = [0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, TRP.MAT_R]
const TRP_RING_R = TRP.R - 0.07
// Geometri leher angka 8. th0 = sudut titik temu (cusp) kedua cincin di (0, ±z) diukur dari pusat pad; thM = sudut tempat cincin masuk ke lingkaran matras pad seberang.
// Di antara thM..th0 cincin berada di luar kedua matras, di situlah leher (matras gelap + bingkai merah) mengisi celah.
const TRP_NECK = (() => {
  const OFF = TRP_PAD_X, rr = TRP_RING_R, M = TRP.MAT_R
  const th0 = Math.acos(Math.min(1, OFF / rr))
  const thM = Math.acos(clampN((rr * rr + 4 * OFF * OFF - M * M) / (4 * OFF * rr), -1, 1))
  const zq = Math.sqrt(Math.max(0, M * M - OFF * OFF)) // titik potong kedua lingkaran matras (x = 0)
  const arc = (cx, r, a0, a1, n, sx = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + sx * r * Math.cos(a), r * Math.sin(a)] })
  const aP = Math.atan2(rr * Math.sin(thM), -OFF + rr * Math.cos(thM) - OFF) // sudut titik P (pertemuan cincin pad A & matras pad B) terhadap pusat B
  const aQb = Math.atan2(zq, -OFF), aQa = Math.atan2(zq, OFF)
  const aPa = Math.atan2(rr * Math.sin(thM), OFF + (-(-OFF + rr * Math.cos(thM)))) // sudut P cermin (pad B) terhadap pusat A
  // sebidang celah (z > 0): cusp -> busur cincin A turun ke P_A -> sisi matras B ke Q -> sisi matras A ke P_B -> busur cincin B naik ke cusp
  const pts = [
    ...arc(-OFF, rr, th0, thM, 8),
    ...arc(OFF, M, aP, aQb, 8),
    ...arc(-OFF, M, aQa, aPa, 8),
    ...arc(OFF, rr, thM, th0, 8, -1),
  ]
  return { th0, thM, zc: rr * Math.sin(th0), px: -OFF + rr * Math.cos(thM), pz: rr * Math.sin(thM), pts }
})()

function TrampolinePad({ world, idx = 0, slot = 0, x = 0, neck = 0 }) {
  // neck: 0 = pad tunggal; +1 = leher di sisi +X pad ini (pad kiri); -1 = leher di sisi -X (pad kanan)
  const dipRef = useRef(0), applied = useRef(0)
  const geo = useMemo(() => new THREE.LatheGeometry(TRP_RINGS.map((r) => new THREE.Vector2(r, 0)), 48), [])
  useEffect(() => () => geo.dispose(), [geo])
  useFrame((_, dtRaw) => {
    const tr = world.current.trampolines[idx] && world.current.trampolines[idx].slots[slot]
    if (!tr) return
    dipRef.current = tr.occ ? tr.dip : THREE.MathUtils.damp(dipRef.current, 0, 14, Math.min(dtRaw, 0.05)) // tanpa penghuni: matras naik kembali dengan halus
    const d = dipRef.current
    if (Math.abs(d - applied.current) < 0.0005) return
    applied.current = d
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getZ(i)) / TRP.MAT_R
      pos.setY(i, -TRP.SAG * d * (1 - r * r)) // lesakan parabola: paling dalam di tengah, 0 di tepi
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  })
  const R = TRP.R, ringR = TRP_RING_R
  const ringArc = neck ? Math.PI * 2 - 2 * TRP_NECK.th0 : Math.PI * 2 // cincin pad kembar terbuka di sisi leher
  const ringStart = neck > 0 ? TRP_NECK.th0 : neck < 0 ? Math.PI + TRP_NECK.th0 : 0
  const inNeck = (px, pz, m) => neck !== 0 && Math.hypot(px - neck * 2 * TRP_PAD_X, pz) < ringR + m // titik berada di dalam lingkaran pad seberang (area leher)
  return (
    <group position={[x, 0, 0]}>
      {/* matras kain */}
      <mesh geometry={geo} position={[0, TRP.MAT_Y, 0]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#2b3445" roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {/* cincin rangka + bantalan pelindung pegas (busur terbuka di sisi leher pada mode kembar) */}
      <mesh position={[0, TRP.MAT_Y, 0]} rotation={[Math.PI / 2, 0, ringStart]} castShadow receiveShadow>
        <torusGeometry args={[ringR, 0.07, 14, neck ? Math.ceil((ringArc / (Math.PI * 2)) * 56) : 56, ringArc]} />
        <meshStandardMaterial color="#e5533d" roughness={0.55} />
      </mesh>
      {/* pegas penghubung matras ke cincin (yang berada di area leher disembunyikan) */}
      {Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2, r = (TRP.MAT_R + ringR - 0.07) / 2
        if (inNeck(Math.cos(a) * r, Math.sin(a) * r, 0)) return null
        return (
          <mesh key={i} position={[Math.cos(a) * r, TRP.MAT_Y, Math.sin(a) * r]} rotation={[0, -a, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, ringR - 0.07 - TRP.MAT_R + 0.04, 6]} />
            <meshStandardMaterial color="#cfd5df" metalness={0.9} roughness={0.3} />
          </mesh>
        )
      })}
      {/* 6 kaki penyangga pendek + tapak (kaki di area leher disembunyikan agar tidak menembus jembatan) */}
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6, lx = Math.cos(a) * ringR, lz = Math.sin(a) * ringR
        if (inNeck(lx, lz, 0.05)) return null
        return (
          <group key={i} position={[lx, 0, lz]}>
            <mesh position={[0, TRP.MAT_Y / 2, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.045, TRP.MAT_Y, 10]} />
              <meshStandardMaterial color="#9aa3b2" metalness={0.85} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.02, 0]} castShadow>
              <cylinderGeometry args={[0.11, 0.11, 0.04, 14]} />
              <meshStandardMaterial color="#3a3f4a" roughness={0.7} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

// Leher jembatan angka 8 di (0, MAT_Y, 0): dua keping matras gelap (di celah antara matras & cincin, kiri-kanan sumbu Z) + bingkai merah yang melanjutkan cincin
// kedua pad sampai bertemu di titik pinggang, sehingga kedua lingkaran menyatu rapi membentuk ∞.
function TrampolineNeck() {
  const N = TRP_NECK, OFF = TRP_PAD_X, rr = TRP_RING_R
  const geos = useMemo(() => [1, -1].map((sz) => new THREE.ShapeGeometry(new THREE.Shape(N.pts.map(([x, z]) => new THREE.Vector2(x, -sz * z))))), []) // y bentuk = -z karena dirotasi -90° ke bidang lantai
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos])
  const dArc = N.th0 - N.thM, nSeg = Math.max(3, Math.ceil((dArc / (Math.PI * 2)) * 56))
  const arcs = [ // [pusat X, sudut awal]: busur cincin di luar matras seberang (kiri: pad A, kanan: pad B; atas/bawah sumbu X)
    [-OFF, N.thM], [-OFF, -N.th0], [OFF, Math.PI - N.th0], [OFF, Math.PI + N.thM],
  ]
  const joints = [[0, N.zc], [0, -N.zc], [N.px, N.pz], [N.px, -N.pz], [-N.px, N.pz], [-N.px, -N.pz]]
  return (
    <group position={[0, TRP.MAT_Y, 0]}>
      {geos.map((g, i) => (
        <mesh key={`m${i}`} geometry={g} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#2b3445" roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {arcs.map(([cx, st], i) => (
        <mesh key={`a${i}`} position={[cx, 0, 0]} rotation={[Math.PI / 2, 0, st]} castShadow receiveShadow>
          <torusGeometry args={[rr, 0.07, 14, nSeg, dArc]} />
          <meshStandardMaterial color="#e5533d" roughness={0.55} />
        </mesh>
      ))}
      {joints.map(([x, z], i) => (
        <mesh key={`j${i}`} position={[x, 0, z]} castShadow>
          <sphereGeometry args={[0.07, 12, 10]} />
          <meshStandardMaterial color="#e5533d" roughness={0.55} />
        </mesh>
      ))}
    </group>
  )
}

function Trampoline({ world, idx = 0, level = 1 }) {
  if (level < TRP_TWIN_LV) return <TrampolinePad key="solo" world={world} idx={idx} slot={0} x={0} neck={0} />
  return (
    <group>
      <TrampolinePad key="p0" world={world} idx={idx} slot={0} x={-TRP_PAD_X} neck={1} />
      <TrampolinePad key="p1" world={world} idx={idx} slot={1} x={TRP_PAD_X} neck={-1} />
      <TrampolineNeck />
    </group>
  )
}

/* ============================ TEROWONGAN ============================ */
function Tunnel({ k = 0 }) {
  useLayoutVer()
  const tp = LAYOUT.cages[k].tunnel, ext = tp.ext || [], br = tp.br
  // geometri bergantung pada potongan; bila ujung tersambung/menempel, juga pada posisi/putaran terowongan & geseran lubang
  const posDep = (a) => (a && (a.conn || a.dock) ? `|${tp.x},${tp.z},${tp.rot}${a.conn ? `,${LAYOUT.bridges[a.conn]}` : ''}` : '')
  const sig = `${ext.join('')}|${tp.conn || ''}|${tp.drop ? 1 : 0}${tp.dock ? 1 : 0}${posDep(tp)}#${br ? `${(br.ext || []).join('')}|${br.conn || ''}|${br.drop ? 1 : 0}${br.dock ? 1 : 0}${posDep(br)}` : ''}`
  const arms = useMemo(() => {
    const f = tunnelFull(tp, k), J = tunnelJunction(ext)
    // satu lengan: kurva, tabung, cincin sambungan, tiang penyangga & cincin ujung (jatuhan/tempelan)
    const mk = (ctrl, isBase, joints, endMark) => {
      const curve = isBase ? TUN_AXIS_C : catmull(ctrl.map(([x, y, z]) => V(x, y, z)))
      const tube = new THREE.TubeGeometry(curve, isBase ? 80 : Math.max(60, Math.ceil(curve.getLength() * 16)), 0.62, 24, false)
      const last = ctrl.length - 1
      const ringAt = (i) => { const t = i / last; return { p: curve.getPoint(t), q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), curve.getTangent(t).normalize()) } }
      return {
        tube,
        rings: joints.map((i) => ringAt(Math.min(i, last))),
        // tiang kayu penyangga di sambungan antar-potongan yang naik (dari lantai sampai dasar tabung); bagian yang sangat tinggi menggantung
        posts: joints.filter((i) => i > 0 && i <= last && ctrl[i][1] > TUN_Y + 0.5 && ctrl[i][1] < 3.4).map((i) => { const [x, y, z] = ctrl[i]; return { x, z, h: Math.max(0.1, y - TUN_Y) } }),
        endRing: endMark ? ringAt(last) : null, // cincin kayu besar di ujung jatuhan / tempelan kaca
      }
    }
    const jointsOf = (list, start) => { const out = [start]; let c = start; list.forEach((code) => { c += TUN_EXT_MOD[code].n; out.push(c) }); return out }
    const mainJoints = [0, ...jointsOf(ext, TUN_BASE_CTRL.length - 1)]
    if (J) mainJoints.push(J.idx) // cincin kerah di simpangan T
    const out = [mk(f.ctrl, f.ctrl.length <= TUN_BASE_CTRL.length, mainJoints, tp.drop || tp.dock)]
    if (f.branch) out.push(mk(f.branch.ctrl, false, jointsOf(br.ext || [], 2), br.drop || br.dock))
    return out
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group>
      {arms.map((g, ai) => (
        <group key={ai}>
          <mesh geometry={g.tube}>
            <meshPhysicalMaterial color="#d8f1ff" transparent opacity={0.28} roughness={0.04} clearcoat={1}
              side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {g.rings.map((r, i) => (
            <mesh key={i} position={r.p} quaternion={r.q} castShadow>
              <torusGeometry args={[0.62, 0.07, 12, 32]} />{wood}
            </mesh>
          ))}
          {g.endRing && (
            <mesh position={g.endRing.p} quaternion={g.endRing.q} castShadow>
              <torusGeometry args={[0.72, 0.12, 12, 32]} />{wood}
            </mesh>
          )}
          {g.posts.map((o, i) => (
            <mesh key={`p${i}`} position={[o.x, 0.04 + o.h / 2, o.z]} castShadow>
              <cylinderGeometry args={[0.08, 0.1, o.h, 12]} />{wood}
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/* ============ BINGKAI PROPERTI + EDITOR TATA LETAK (3D) ============= */
const grabCursor = (on) => { try { document.body.style.cursor = on ? 'grab' : 'auto' } catch (e) { /* abaikan */ } }
// Memasang transformasi (x, z, rot) dari LAYOUT pada geometri kanonik tiap frame; klik/drag aktif hanya di Mode Edit
function PropFrame({ k, type, edit, children }) {
  const g = useRef()
  const place = () => {
    if (!g.current) return
    const p = type === 'bottle' ? bottleFrame(LAYOUT.cages[k].bottle) : LAYOUT.cages[k][type]
    g.current.position.set(p.x, 0, p.z)
    g.current.rotation.y = (p.rot * Math.PI) / 2
  }
  useLayoutEffect(place)
  useFrame(place)
  return (
    <group
      ref={g}
      onPointerDown={edit.on ? (e) => { e.stopPropagation(); edit.begin({ k, type }, e) } : undefined}
      onPointerOver={edit.on ? (e) => { e.stopPropagation(); grabCursor(true) } : undefined}
      onPointerOut={edit.on ? () => grabCursor(false) : undefined}
    >
      {children}
    </group>
  )
}

/* ===================== TEROWONGAN ANTAR-KANDANG ===================== */
// Geometri dasar dibuat sekali di posisi default (axis0); menggeser lubang = menggeser seluruh tabung + kedua cincin secara rigid & sinkron.
function BridgeTunnel({ bridge, edit }) {
  const g = useRef(), halo = useRef([])
  const base = bridge.axis0
  const tube = useMemo(() => new THREE.TubeGeometry(base, 48, 0.62, 24, false), [base])
  // cincin kayu di kedua mulut (dalam kandang) dan tepat di dinding kaca masing-masing kandang
  const rings = useMemo(() => [0, 0.143, 0.857, 1].map((u) => {
    const p = base.getPointAt(u), t = base.getTangentAt(u)
    return { p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t) }
  }), [base])
  useFrame(() => {
    const d = bridge.t - bridge.t0
    if (g.current) g.current.position.set(bridge.o === 'v' ? d : 0, 0, bridge.o === 'h' ? d : 0)
    const on = EDITSTATE.on, es = EDITSTATE.sel
    const sel = on && es && es.type === 'bridge' && es.id === bridge.id
    const bad = on && ownerIssues(0, `bridge:${bridge.id}`).length > 0
    halo.current.forEach((m) => {
      if (!m) return
      m.visible = on
      if (on) { m.material.color.set(bad ? '#ef4444' : sel ? '#22c55e' : '#38bdf8'); m.material.opacity = sel ? 0.6 : bad ? 0.55 : 0.28 }
    })
  })
  return (
    <group
      ref={g}
      onPointerDown={edit.on ? (e) => {
        e.stopPropagation()
        const cur = edit.sel && (edit.sel.k === bridge.a || edit.sel.k === bridge.b) ? edit.sel.k : bridge.a
        edit.begin({ k: cur, type: 'bridge', id: bridge.id }, e)
      } : undefined}
      onPointerOver={edit.on ? (e) => { e.stopPropagation(); grabCursor(true) } : undefined}
      onPointerOut={edit.on ? () => grabCursor(false) : undefined}
    >
      <mesh geometry={tube}>
        <meshPhysicalMaterial color="#d8f1ff" transparent opacity={0.28} roughness={0.04} clearcoat={1}
          side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {rings.map((r, i) => (
        <mesh key={i} position={r.p} quaternion={r.q} castShadow>
          <torusGeometry args={[0.62, 0.07, 12, 32]} />{wood}
        </mesh>
      ))}
      {/* halo seleksi di kedua mulut (hanya Mode Edit) */}
      {[0, 1].map((u, i) => {
        const p = base.getPointAt(u), t = base.getTangentAt(u)
        return (
          <mesh key={u} ref={(el) => { halo.current[i] = el }} visible={false} raycast={nullRay} renderOrder={4}
            position={p} quaternion={new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t)}>
            <torusGeometry args={[0.7, 0.14, 10, 32]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        )
      })}
    </group>
  )
}

// Jejak lantai berbentuk kapsul (stadium) satu mesh -> tidak ada penumpukan alpha di sambungan
function Stadium({ s, color, opacity, y }) {
  const geo = useMemo(() => {
    const L = Math.hypot(s.bx - s.ax, s.bz - s.az), r = s.r, sh = new THREE.Shape()
    sh.moveTo(0, -r); sh.lineTo(L, -r); sh.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false)
    sh.lineTo(0, r); sh.absarc(0, 0, r, Math.PI / 2, Math.PI * 1.5, false)
    return new THREE.ShapeGeometry(sh, 12)
  }, [s.ax, s.az, s.bx, s.bz, s.r])
  return (
    <group position={[s.ax, y, s.az]} rotation-y={Math.atan2(-(s.bz - s.az), s.bx - s.ax)}>
      <mesh geometry={geo} rotation-x={-Math.PI / 2} raycast={nullRay} renderOrder={5}>
        <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
function Footprint({ shapes, color, opacity, y = 0.045 }) {
  return shapes.map((s, i) => (s.box ? (
    <mesh key={i} raycast={nullRay} rotation-x={-Math.PI / 2} position={[(s.x0 + s.x1) / 2, y, (s.z0 + s.z1) / 2]} renderOrder={5}>
      <planeGeometry args={[s.x1 - s.x0, s.z1 - s.z0]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  ) : <Stadium key={i} s={s} color={color} opacity={opacity} y={y} />))
}
// Overlay Mode Edit per kandang: jejak semua properti (biru), terpilih (hijau), bermasalah (merah) + titik terhalang + titik minum hamster
function EditOverlay({ k, edit }) {
  useLayoutVer()
  if (!edit.on) return null
  const D = DER[k], issues = getValidation(k)
  const pick = (g) => {
    const bad = issues.some((i) => i.owners.includes(g)), sel = edit.sel && edit.sel.k === k && edit.sel.type === g
    return { color: bad ? '#ef4444' : sel ? '#22c55e' : '#38bdf8', opacity: sel ? 0.42 : bad ? 0.34 : 0.14 }
  }
  const b = pick('bottle')
  return (
    <group>
      {['slide', 'wheel', 'tunnel'].map((g) => <Footprint key={g} shapes={D.disp.filter((s) => s.g === g)} {...pick(g)} />)}
      {D.disp.filter((s) => s.g === 'trampoline').map((s, i) => {
        const c = pick('trampoline')
        return (
          <mesh key={`tr${i}`} raycast={nullRay} rotation-x={-Math.PI / 2} position={[s.ax, 0.045, s.az]} renderOrder={5}>
            <circleGeometry args={[s.r, 40]} />
            <meshBasicMaterial color={c.color} transparent opacity={c.opacity} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )
      })}
      <mesh raycast={nullRay} rotation-x={-Math.PI / 2} position={[D.bottle.stand.x, 0.05, D.bottle.stand.z]} renderOrder={5}>
        <ringGeometry args={[0.16, 0.26, 24]} />
        <meshBasicMaterial color={b.color} transparent opacity={0.9} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {issues.filter((i) => i.x !== undefined).map((i, n) => (
        <mesh key={n} raycast={nullRay} rotation-x={-Math.PI / 2} position={[i.x, 0.07, i.z]} renderOrder={6}>
          <circleGeometry args={[0.22, 20]} />
          <meshBasicMaterial color="#dc2626" transparent opacity={0.85} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

// Pengendali drag di lantai/dinding: mengunci orbit kamera selama item digeser, lalu melepasnya kembali
function EditLayer({ edit, dragApi }) {
  const camera = useThree((st) => st.camera), gl = useThree((st) => st.gl), controls = useThree((st) => st.controls)
  const editRef = useRef(edit)
  editRef.current = edit
  useEffect(() => {
    let off = null
    const snap = (v) => Math.round(v / 0.05) * 0.05
    dragApi.current = {
      begin(sel, e) {
        if (off) off()
        editRef.current.select(sel)
        const planeY = sel.type === 'bottle' ? 1.6 : sel.type === 'bridge' ? 0.66 : 0
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY)
        const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), pt = new THREE.Vector3()
        const hit = (ev) => {
          const r = gl.domElement.getBoundingClientRect()
          ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1)
          rc.setFromCamera(ndc, camera)
          return rc.ray.intersectPlane(plane, pt) ? pt : null
        }
        const ne = e.nativeEvent, p0 = hit(ne)
        if (!p0) return
        const C = cageCenter(sel.k), sx = ne.clientX, sy = ne.clientY
        const start = p0.clone()
        const cur0 = sel.type === 'bridge' ? null : { ...LAYOUT.cages[sel.k][sel.type] }
        const br = sel.type === 'bridge' ? BRIDGES.find((b) => b.id === sel.id) : null
        const t0 = br ? br.t : 0
        const along = (wall, lx, lz) => (wall === 'left' || wall === 'right' ? lz : lx)
        let s0 = cur0 && sel.type === 'bottle' ? cur0.s : 0, a0 = cur0 && sel.type === 'bottle' ? along(cur0.wall, p0.x - C.x, p0.z - C.z) : 0
        let moved = false
        if (controls) controls.enabled = false // kamera terkunci selama menggeser
        const move = (ev) => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return // abaikan getaran jari saat sekadar mengetuk
          moved = true
          const p = hit(ev)
          if (!p) return
          const dx = p.x - start.x, dz = p.z - start.z
          if (sel.type === 'bridge') setBridgeT(sel.id, snap(t0 + (br.o === 'h' ? dz : dx)))
          else if (sel.type === 'bottle') {
            const lx = p.x - C.x, lz = p.z - C.z, cb = LAYOUT.cages[sel.k].bottle
            const dist = { back: lz + CAGE_D / 2, front: CAGE_D / 2 - lz, left: lx + CAGE_W / 2, right: CAGE_W / 2 - lx }
            const near = WALLS.reduce((m, w) => (dist[w] < dist[m] ? w : m), cb.wall)
            if (near !== cb.wall && dist[near] < dist[cb.wall] - 1.0) { // ditarik mendekati dinding lain: pindah dinding
              s0 = along(near, lx, lz); a0 = s0
              layoutPlace(sel.k, 'bottle', { wall: near, s: snap(s0) })
            } else layoutPlace(sel.k, 'bottle', { s: snap(s0 + along(cb.wall, lx, lz) - a0) })
          } else {
            layoutPlace(sel.k, sel.type, { x: snap(cur0.x + dx), z: snap(cur0.z + dz) }, sel.type === 'slide' ? { magnet: 0.45 } : {})
          }
        }
        const up = () => { off && off() }
        off = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
          window.removeEventListener('pointercancel', up)
          if (controls) controls.enabled = true
          off = null
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
        window.addEventListener('pointercancel', up)
      },
    }
    return () => { if (off) off(); dragApi.current = null }
  }, [camera, gl, controls, dragApi])
  return null
}

export { SlideSet, Wheel, TRP_RINGS, TRP_RING_R, TRP_NECK, TrampolinePad, TrampolineNeck, Trampoline, Tunnel, grabCursor, PropFrame, BridgeTunnel, Stadium, Footprint, EditOverlay, EditLayer }
