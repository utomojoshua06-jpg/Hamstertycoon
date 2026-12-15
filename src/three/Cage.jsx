import { cosmeticItem } from '../data/gameplay'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { applyBalloonSkin, finishTex } from './HamsterModel'
import { CAGE_D, CAGE_H, CAGE_W, TABLE_D, TABLE_W } from '../game/layout'
import { BC, FW, JC, JC_CURVE, bumpStep, coasterSeat, coasterYaw, ferrisAngle } from '../game/hamsterAI'

/* ============================= KANDANG ============================== */
const BEDDING_CACHE = new Map()
function makeBeddingTexture(theme) {
  const sk = (cosmeticItem('floor', theme) || cosmeticItem('floor', 'chips')).skin
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d'), rnd = Math.random
  if (sk.kind === 'chips') { // bawaan: serbuk kayu
    x.fillStyle = '#e8c89b'
    x.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 900; i++) {
      x.strokeStyle = `hsl(${28 + rnd() * 10},${55 + rnd() * 20}%,${58 + rnd() * 26}%)`
      x.lineWidth = 1 + rnd() * 2
      const px = rnd() * 256, py = rnd() * 256, a = rnd() * Math.PI
      x.beginPath()
      x.moveTo(px, py)
      x.quadraticCurveTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6, px + Math.cos(a) * 12, py + Math.sin(a) * 10)
      x.stroke()
    }
  } else if (sk.kind === 'speckle') { // pasir / salju: bintik halus
    x.fillStyle = sk.base; x.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 1800; i++) { x.fillStyle = sk.palette[(rnd() * sk.palette.length) | 0]; x.beginPath(); x.arc(rnd() * 256, rnd() * 256, 0.6 + rnd() * 1.6, 0, Math.PI * 2); x.fill() }
    if (sk.ripples) { // riak pasir
      x.strokeStyle = sk.ripples; x.globalAlpha = 0.5; x.lineWidth = 1.5
      for (let i = 0; i < 14; i++) { const y0 = rnd() * 256; x.beginPath(); x.moveTo(0, y0); for (let px = 0; px <= 256; px += 16) x.lineTo(px, y0 + Math.sin(px / 24 + i) * 3); x.stroke() }
      x.globalAlpha = 1
    }
    if (sk.sparkle) { x.fillStyle = '#ffffff'; for (let i = 0; i < 140; i++) x.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5) }
  } else if (sk.kind === 'grass') { // rumput (+ bunga opsional)
    x.fillStyle = sk.base; x.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 1600; i++) {
      x.strokeStyle = sk.palette[(rnd() * sk.palette.length) | 0]; x.lineWidth = 1 + rnd() * 1.2
      const px = rnd() * 256, py = rnd() * 256
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 5, py - (6 + rnd() * 8)); x.stroke()
    }
    if (sk.flowers) for (let i = 0; i < 70; i++) {
      const cx = rnd() * 256, cy = rnd() * 256
      x.fillStyle = sk.flowers[(rnd() * sk.flowers.length) | 0]
      for (let p = 0; p < 5; p++) { const a = (p * Math.PI * 2) / 5; x.beginPath(); x.arc(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, 2.2, 0, Math.PI * 2); x.fill() }
      x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(cx, cy, 1.6, 0, Math.PI * 2); x.fill()
    }
  } else { // galaxy: langit malam
    x.fillStyle = sk.base; x.fillRect(0, 0, 256, 256)
    for (const [cx, cy, r, col] of [[60, 70, 90, '124,92,255'], [190, 160, 100, '40,190,200'], [210, 40, 70, '200,80,200'], [70, 210, 80, '80,120,255']]) {
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
      g.addColorStop(0, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`)
      x.fillStyle = g; x.fillRect(0, 0, 256, 256)
    }
    for (let i = 0; i < 260; i++) { x.fillStyle = ['#ffffff', '#ffe9a8', '#bcd7ff'][(rnd() * 3) | 0]; x.beginPath(); x.arc(rnd() * 256, rnd() * 256, 0.4 + rnd() * 0.9, 0, Math.PI * 2); x.fill() }
    x.fillStyle = '#ffffff'
    for (let i = 0; i < 16; i++) { const cx = rnd() * 256, cy = rnd() * 256; x.fillRect(cx - 3, cy - 0.5, 6, 1); x.fillRect(cx - 0.5, cy - 3, 1, 6) }
  }
  const t = finishTex(c, [6, 4])
  return t
}
function useBeddingTexture(theme = 'chips') { // tema lantai kandang (kosmetik); tiap tema digambar sekali
  return useMemo(() => {
    if (!BEDDING_CACHE.has(theme)) BEDDING_CACHE.set(theme, makeBeddingTexture(theme))
    return BEDDING_CACHE.get(theme)
  }, [theme])
}

const wood = <meshStandardMaterial color="#8a5a2f" roughness={0.7} />
const glassMat = (
  <meshPhysicalMaterial color="#e8f6ff" transparent opacity={0.14} roughness={0.04} metalness={0}
    ior={1.49} clearcoat={1} clearcoatRoughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
)

// Meja untuk grid 2x2 (4 kandang 18x12 + celah 2,5) dengan sedikit ruang di sekelilingnya untuk terowongan luar kandang
function Table() {
  return (
    <mesh position={[0, -0.6, 0]} receiveShadow>
      <boxGeometry args={[TABLE_W, 0.6, TABLE_D]} />
      <meshStandardMaterial color="#a9784a" roughness={0.8} />
    </mesh>
  )
}


// Balok silinder antara dua titik (a, b = [x, y, z] lokal)
function Beam({ a, b, r = 0.1, color = '#8a5a35' }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va)
    const len = d.length()
    return { pos: va.clone().add(vb).multiplyScalar(0.5), len, quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()) }
  }, [a[0], a[1], a[2], b[0], b[1], b[2]]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh position={pos} quaternion={quat}>
      <cylinderGeometry args={[r, r, len, 8]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  )
}

const FERRIS_COLORS = ['#ef6f6c', '#f6c453', '#7bc47f', '#6fb1e0', '#b48ee0', '#f19ac1']
// Bianglala: platform kayu di belakang meja + roda berputar + 6 gondola yang selalu tegak. Waktu roda = world.current.ferris.t
function FerrisWheel({ world }) {
  const rim = useRef(), cabs = useRef([])
  useFrame((_, dtRaw) => {
    const F = world.current.ferris
    F.t += Math.min(dtRaw, 0.05)
    if (rim.current) rim.current.rotation.z = (2 * Math.PI * F.t) / FW.PERIOD
    for (let i = 0; i < FW.N; i++) {
      const c = cabs.current[i]
      if (!c) continue
      const a = ferrisAngle(i, F.t)
      c.position.set(FW.CX + FW.R * Math.cos(a), FW.HUBY + FW.R * Math.sin(a), FW.CZ)
    }
  })
  const frame = '#f4e4c1'
  return (
    <group>
      <mesh position={[FW.CX, -0.6, FW.CZ]} receiveShadow>
        <boxGeometry args={[26, 0.6, 11]} />
        <meshStandardMaterial color="#a9784a" roughness={0.8} />
      </mesh>
      {/* kaki penyangga + poros */}
      {[-0.95, 0.95].map((z) => [-1, 1].map((sg) => (
        <Beam key={`${z}${sg}`} a={[FW.CX + sg * 3.6, -0.3, FW.CZ + z]} b={[FW.CX, FW.HUBY, FW.CZ + z]} r={0.14} />
      )))}
      <mesh position={[FW.CX, FW.HUBY, FW.CZ]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 1.5, 16]} />
        <meshStandardMaterial color="#c9a36a" roughness={0.6} metalness={0.2} />
      </mesh>
      {/* roda (berputar) */}
      <group ref={rim} position={[FW.CX, FW.HUBY, FW.CZ]}>
        {[-0.55, 0.55].map((z) => (
          <group key={z} position={[0, 0, z]}>
            <mesh><torusGeometry args={[FW.R, 0.09, 8, 48]} /><meshStandardMaterial color={frame} roughness={0.5} /></mesh>
            {[0, 1, 2, 3, 4, 5].map((j) => (
              <mesh key={j} rotation={[0, 0, (j * Math.PI) / 6]}><boxGeometry args={[FW.R * 2, 0.06, 0.06]} /><meshStandardMaterial color={frame} roughness={0.5} /></mesh>
            ))}
          </group>
        ))}
      </group>
      {/* gondola: posisi diatur tiap frame, selalu tegak */}
      {Array.from({ length: FW.N }, (_, i) => (
        <group key={i} ref={(el) => { cabs.current[i] = el }}>
          <mesh><sphereGeometry args={[0.12, 8, 6]} /><meshStandardMaterial color="#6b4a2b" /></mesh>
          {[-1, 1].map((sg) => <Beam key={sg} a={[0, 0, 0]} b={[sg * 0.78, FW.SEAT_DY + 0.5, 0]} r={0.03} color="#6b4a2b" />)}
          <mesh position={[0, FW.SEAT_DY - 0.05, 0]}><boxGeometry args={[1.8, 0.1, 1.5]} /><meshStandardMaterial color="#8a5a2f" roughness={0.8} /></mesh>
          {[-1, 1].map((sg) => (
            <group key={sg}>
              <mesh position={[0, FW.SEAT_DY + 0.24, sg * 0.72]}><boxGeometry args={[1.8, 0.46, 0.06]} /><meshStandardMaterial color={FERRIS_COLORS[i % FERRIS_COLORS.length]} roughness={0.55} /></mesh>
              <mesh position={[sg * 0.87, FW.SEAT_DY + 0.24, 0]}><boxGeometry args={[0.06, 0.46, 1.5]} /><meshStandardMaterial color={FERRIS_COLORS[i % FERRIS_COLORS.length]} roughness={0.55} /></mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

// Balon udara penjemput: anak <group> hamster (ikut posisi & arah hamster); ukuran/tampil diatur <Hamster> lewat ref (0 = tersembunyi)
const BALLOON_COLORS = ['#ef6f6c', '#f6c453', '#7bc47f', '#6fb1e0']
function FerryBalloon({ bref, k = 0, world }) {
  const col = BALLOON_COLORS[k % BALLOON_COLORS.length]
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }), [col]) // 1 material untuk kantong & kerucut
  const cur = useRef('classic')
  useFrame(() => { // kosmetik "Warna Balon": ganti kulit saat pilihan berubah (hanya membandingkan string tiap frame)
    const id = (world && world.current.cos && world.current.cos.equipped.balloon) || 'classic'
    if (id !== cur.current) { cur.current = id; applyBalloonSkin(mat, id, col) }
  })
  return (
    <group ref={bref} visible={false}>
      <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.6, 0.5, 0.1, 14]} /><meshStandardMaterial color="#b98a5a" roughness={0.9} /></mesh>
      <mesh position={[0, 0.36, 0]}><cylinderGeometry args={[0.68, 0.6, 0.5, 14, 1, true]} /><meshStandardMaterial color="#c99b66" roughness={0.9} side={THREE.DoubleSide} /></mesh>
      {[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b], i) => (
        <mesh key={i} position={[a * 0.4, 1.35, b * 0.4]}><cylinderGeometry args={[0.012, 0.012, 2, 4]} /><meshStandardMaterial color="#8a6a45" /></mesh>
      ))}
      <mesh position={[0, 2.95, 0]} scale={[1, 1.15, 1]} material={mat}><sphereGeometry args={[1, 24, 16]} /></mesh>
      <mesh position={[0, 2.05, 0]} rotation={[Math.PI, 0, 0]} material={mat}><coneGeometry args={[0.55, 0.5, 14]} /></mesh>
    </group>
  )
}


const COASTER_COLORS = ['#ef6f6c', '#f6c453', '#7bc47f', '#6fb1e0']
// Jet coaster: platform + rel kembar + bantalan + tiang + kereta. Waktu = world.current.coaster.t
function JetCoaster({ world }) {
  const carts = useRef([]), tiesRef = useRef(), pilRef = useRef()
  const geo = useMemo(() => {
    const L = 360, up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), t = new THREE.Vector3()
    const left = [], right = [], ties = [], pillars = []
    for (let k = 0; k < L; k++) {
      const u = k / L
      JC_CURVE.getPointAt(u, p); JC_CURVE.getTangentAt(u, t)
      const side = new THREE.Vector3().crossVectors(t, up).normalize() // horizontal, tegak lurus lintasan
      left.push(p.clone().addScaledVector(side, -0.5)); right.push(p.clone().addScaledVector(side, 0.5))
      if (k % 5 === 0) { // bantalan rel
        const m = new THREE.Matrix4().makeBasis(side, new THREE.Vector3().crossVectors(t, side).normalize(), t.clone())
        m.setPosition(p.x, p.y - 0.08, p.z)
        ties.push(m)
      }
      if (k % 12 === 0 && p.y > 0.8) pillars.push({ x: p.x, z: p.z, top: p.y - 0.15 }) // tiang penyangga
    }
    return { left: new THREE.CatmullRomCurve3(left, true), right: new THREE.CatmullRomCurve3(right, true), ties, pillars }
  }, [])
  useLayoutEffect(() => {
    geo.ties.forEach((m, i) => tiesRef.current.setMatrixAt(i, m))
    tiesRef.current.instanceMatrix.needsUpdate = true
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3()
    geo.pillars.forEach((pl, i) => { const h = pl.top + 0.3; ps.set(pl.x, -0.3 + h / 2, pl.z); sc.set(1, h, 1); mm.compose(ps, q, sc); pilRef.current.setMatrixAt(i, mm) })
    pilRef.current.instanceMatrix.needsUpdate = true
  }, [geo])
  useFrame((_, dtRaw) => {
    const C = world.current.coaster
    C.t += Math.min(dtRaw, 0.05)
    for (let i = 0; i < JC.N; i++) {
      const c = carts.current[i]
      if (!c) continue
      coasterSeat(i, C.t, c.position)
      c.rotation.y = coasterYaw(i, C.t)
    }
  })
  return (
    <group>
      <mesh position={[JC.CX, -0.6, JC.CZ]} receiveShadow>
        <boxGeometry args={[22, 0.6, 30]} />
        <meshStandardMaterial color="#a9784a" roughness={0.8} />
      </mesh>
      <mesh><tubeGeometry args={[geo.left, 360, 0.09, 6, true]} /><meshStandardMaterial color="#e0584a" roughness={0.45} metalness={0.2} /></mesh>
      <mesh><tubeGeometry args={[geo.right, 360, 0.09, 6, true]} /><meshStandardMaterial color="#e0584a" roughness={0.45} metalness={0.2} /></mesh>
      <instancedMesh ref={tiesRef} args={[null, null, geo.ties.length]} frustumCulled={false}>
        <boxGeometry args={[1.25, 0.07, 0.16]} /><meshStandardMaterial color="#5a3b22" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={pilRef} args={[null, null, geo.pillars.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.08, 0.08, 1, 6]} /><meshStandardMaterial color="#e9e2d3" roughness={0.6} />
      </instancedMesh>
      {Array.from({ length: JC.N }, (_, i) => (
        <group key={i} ref={(el) => { carts.current[i] = el }}>
          <mesh position={[0, -0.1, 0]}><boxGeometry args={[1.3, 0.18, 1.9]} /><meshStandardMaterial color={COASTER_COLORS[i % COASTER_COLORS.length]} roughness={0.5} /></mesh>
          {[-1, 1].map((sg) => (
            <mesh key={sg} position={[sg * 0.62, 0.2, 0]}><boxGeometry args={[0.08, 0.5, 1.9]} /><meshStandardMaterial color={COASTER_COLORS[i % COASTER_COLORS.length]} roughness={0.5} /></mesh>
          ))}
          <mesh position={[0, 0.2, 0.92]}><boxGeometry args={[1.3, 0.5, 0.08]} /><meshStandardMaterial color={COASTER_COLORS[i % COASTER_COLORS.length]} roughness={0.5} /></mesh>
          <mesh position={[0, 0.2, -0.92]}><boxGeometry args={[1.3, 0.32, 0.08]} /><meshStandardMaterial color={COASTER_COLORS[i % COASTER_COLORS.length]} roughness={0.5} /></mesh>
        </group>
      ))}
    </group>
  )
}


const BUMPER_COLORS = ['#ef6f6c', '#f6c453', '#7bc47f', '#6fb1e0', '#b48ee0', '#f19ac1']
// Arena mobil tabrak: platform + lantai + pagar karet + 6 mobil. Posisi mobil ditulis oleh bumpStep() (world.current.bump)
function BumperArena({ world }) {
  const carts = useRef([])
  useFrame((_, dtRaw) => {
    const F = world.current.bump
    F.t += Math.min(dtRaw, 0.05)
    bumpStep(F, dtRaw)
    F.cars.forEach((c, i) => {
      const g = carts.current[i]
      if (!g) return
      g.position.set(c.x, BC.FLOOR_Y, c.z)
      g.rotation.set(0, c.yaw, c.jig > 0 ? Math.sin(c.jig * 50) * 0.1 * Math.min(1, c.jig * 4) : 0) // bergoyang saat tertabrak
    })
  })
  const rail = <meshStandardMaterial color="#e0584a" roughness={0.6} />
  return (
    <group>
      <mesh position={[BC.CX, -0.6, BC.CZ]} receiveShadow>
        <boxGeometry args={[22, 0.6, 18]} />
        <meshStandardMaterial color="#a9784a" roughness={0.8} />
      </mesh>
      <mesh position={[BC.CX, -0.225, BC.CZ]}>
        <boxGeometry args={[BC.XM * 2, 0.15, BC.ZM * 2]} />
        <meshStandardMaterial color="#4b5563" roughness={0.6} metalness={0.15} />
      </mesh>
      {[-1, 1].map((sg) => (
        <group key={sg}>
          <mesh position={[BC.CX, 0.1, BC.CZ + sg * (BC.ZM + 0.15)]}><boxGeometry args={[BC.XM * 2 + 0.6, 0.5, 0.3]} />{rail}</mesh>
          <mesh position={[BC.CX + sg * (BC.XM + 0.15), 0.1, BC.CZ]}><boxGeometry args={[0.3, 0.5, BC.ZM * 2]} />{rail}</mesh>
        </group>
      ))}
      {Array.from({ length: BC.N }, (_, i) => (
        <group key={i} ref={(el) => { carts.current[i] = el }}>
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.78, 0.78, 0.4, 20]} /><meshStandardMaterial color={BUMPER_COLORS[i % BUMPER_COLORS.length]} roughness={0.45} /></mesh>
          <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.8, 0.12, 8, 24]} /><meshStandardMaterial color="#2d2d33" roughness={0.9} /></mesh>
          <mesh position={[0, 0.75, -0.4]}><boxGeometry args={[0.7, 0.5, 0.14]} /><meshStandardMaterial color={BUMPER_COLORS[i % BUMPER_COLORS.length]} roughness={0.45} /></mesh>
          <mesh position={[0, 0.4, 0.55]}><boxGeometry args={[0.5, 0.2, 0.3]} /><meshStandardMaterial color="#f4efe6" roughness={0.5} /></mesh>
          <mesh position={[0, 1.9, -0.6]}><cylinderGeometry args={[0.03, 0.03, 3, 6]} /><meshStandardMaterial color="#9aa0a6" metalness={0.4} roughness={0.4} /></mesh>
          <mesh position={[0, 3.4, -0.6]}><sphereGeometry args={[0.1, 8, 6]} /><meshStandardMaterial color="#f6c453" /></mesh>
        </group>
      ))}
    </group>
  )
}

// Petak kosong untuk kandang yang belum dibeli
function LockedPlot({ pos }) {
  const w = CAGE_W + 0.5, d = CAGE_D + 0.5
  return (
    <group position={pos}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.29, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#8f6238" transparent opacity={0.5} roughness={1} />
      </mesh>
      {[-1, 1].map((sg) => (
        <group key={sg}>
          <mesh position={[0, -0.26, sg * d / 2]}><boxGeometry args={[w, 0.08, 0.15]} />{wood}</mesh>
          <mesh position={[sg * w / 2, -0.26, 0]}><boxGeometry args={[0.15, 0.08, d]} />{wood}</mesh>
        </group>
      ))}
    </group>
  )
}

// Satu kandang (koordinat lokal, pusat di 0,0). Posisi dunianya diatur grup pembungkus di <Scene>.
function Cage({ tex }) {
  const W = CAGE_W, D = CAGE_D, H = CAGE_H
  return (
    <group>
      {/* alas serbuk kayu #e8c89b */}
      <mesh position={[0, -0.15, 0]} receiveShadow>
        <boxGeometry args={[W + 0.5, 0.3, D + 0.5]} />
        <meshStandardMaterial map={tex} color="#ffffff" roughness={1} />
      </mesh>
      {/* bingkai kayu: tiang sudut */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * W / 2, H / 2, sz * D / 2]} castShadow>
          <boxGeometry args={[0.28, H, 0.28]} />{wood}
        </mesh>
      ))}
      {/* rel atas & bawah */}
      {[0.1, H].map((y) => (
        <group key={y}>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[0, y, s * D / 2]} castShadow><boxGeometry args={[W, 0.2, 0.28]} />{wood}</mesh>
              <mesh position={[s * W / 2, y, 0]} castShadow><boxGeometry args={[0.28, 0.2, D]} />{wood}</mesh>
            </group>
          ))}
        </group>
      ))}
      {/* dinding kaca akrilik */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, H / 2, s * D / 2]}><boxGeometry args={[W, H, 0.05]} />{glassMat}</mesh>
          <mesh position={[s * W / 2, H / 2, 0]}><boxGeometry args={[0.05, H, D]} />{glassMat}</mesh>
        </group>
      ))}
    </group>
  )
}

export { BEDDING_CACHE, makeBeddingTexture, useBeddingTexture, wood, glassMat, Table, Beam, FERRIS_COLORS, FerrisWheel, BALLOON_COLORS, FerryBalloon, COASTER_COLORS, JetCoaster, BUMPER_COLORS, BumperArena, LockedPlot, Cage }
