import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import { BOT, EDITSTATE, NOZZLE_R, NOZZLE_Z, nullRay, ownerIssues } from '../game/layout'
import { initAudio } from '../core/audio'

/* ========================== BOTOL MINUM 3D ========================== */
// Tabung kaca + air biru muda yang tingginya mengikuti level (0-100%) + tutup + pipa sedot logam.
// Dibaca dari world.current.water[k] tiap frame. Klik botol = isi ulang. Hamster yang minum memicu tetesan (world.current.drip[k]).
const SPOUT_DY = BOT.spoutY - 1.12, SPOUT_DZ = BOT.spoutZ - 0
const WATER_H = BOT.H + 0.03 // tinggi air penuh: dari dasar tabung (y0) hingga batas bawah tutup atas (y0 + H + 0,04)
const metalMat = <meshStandardMaterial color="#c9ced6" metalness={0.95} roughness={0.22} />
function WaterBottle({ world, k, onRefill, hl = false }) {
  const water = useRef(), lbl = useRef(), drops = useRef([]), ring = useRef()
  const S = useRef({ lv: 1, txt: '', acc: 0, d: Array.from({ length: 6 }, () => ({ t: -1, x: 0 })) })
  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), W = world.current, s = S.current
    // Tutorial: cincin kuning berkedip di sekeliling botol saat botol yang harus diklik
    if (ring.current) {
      const ed = EDITSTATE.on, es = EDITSTATE.sel
      ring.current.visible = hl || ed
      if (ed) { // Mode Edit: biru = bisa dipilih, hijau = terpilih, merah = posisi bermasalah
        const sel = es && es.k === k && es.type === 'bottle', bad = ownerIssues(k, 'bottle').length > 0
        ring.current.material.color.set(bad ? '#ef4444' : sel ? '#22c55e' : '#38bdf8')
        ring.current.material.opacity = sel ? 0.35 : bad ? 0.32 : 0.14
      } else if (hl) {
        ring.current.material.color.set('#fbbf24')
        ring.current.material.opacity = 0.3 + 0.25 * Math.sin(st.clock.elapsedTime * 6)
      }
    }
    const target = Math.max(0, Math.min(100, W.water[k] ?? 0)) / 100
    s.lv = THREE.MathUtils.damp(s.lv, target, 5, dt)
    if (Math.abs(s.lv - target) < 0.002) s.lv = target
    // Air tumbuh dari dasar tabung ke atas; penuh = sampai batas bawah tutup atas (posisi lokal di dalam group air)
    const m = water.current
    if (m) {
      const h = WATER_H * s.lv
      m.visible = s.lv > 0.004
      m.scale.y = Math.max(0.0001, h)
      m.position.y = h / 2
    }
    // Label di atas botol (DOM hanya ditulis saat berubah)
    const pct = Math.round(target * 100)
    const txt = pct <= 0 ? '🚱 Kosong! Ketuk untuk isi' : pct < 20 ? `⚠️ ${pct}% · hampir habis` : `💧 ${pct}%`
    if (lbl.current && s.txt !== txt) {
      lbl.current.textContent = txt
      lbl.current.style.background = pct <= 0 ? '#fecaca' : pct < 20 ? '#fde68a' : 'rgba(255,255,255,0.92)'
      s.txt = txt
    }
    // Tetesan air dari ujung pipa saat ada yang minum / botol baru diisi
    if (W.drip[k] > 0) {
      W.drip[k] -= dt
      s.acc += dt
      if (s.acc > 0.1) {
        s.acc = 0
        const f = s.d.find((x) => x.t < 0)
        if (f) { f.t = 0; f.x = (Math.random() - 0.5) * 0.05 }
      }
    }
    s.d.forEach((d, i) => {
      const dm = drops.current[i]
      if (!dm) return
      if (d.t < 0) { dm.visible = false; return }
      d.t += dt
      if (d.t > 0.55) { d.t = -1; dm.visible = false; return }
      dm.visible = true
      dm.position.set(0 + d.x, BOT.spoutY - NOZZLE_R - 2.2 * d.t * d.t, NOZZLE_Z - 0.03)
      dm.scale.setScalar(1 - d.t * 0.8)
    })
  })
  return (
    <group
      onClick={(e) => { e.stopPropagation(); if (EDITSTATE.on) return; initAudio(); onRefill(k) }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = EDITSTATE.on ? 'grab' : 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = 'auto' }}
    >
      {/* tabung kaca */}
      <mesh position={[0, BOT.y0 + BOT.H / 2, 0]}>
        <cylinderGeometry args={[BOT.R, BOT.R, BOT.H + 0.1, 28]} />
        <meshPhysicalMaterial color="#dff3ff" transparent opacity={0.2} roughness={0.05} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* air: tinggi diatur tiap frame dari level */}
      <group position={[0, BOT.y0, 0]}>
        <mesh ref={water} visible={false} renderOrder={1}>
          <cylinderGeometry args={[BOT.R * 0.9, BOT.R * 0.9, 1, 24]} />
          <meshPhysicalMaterial color="#38bdf8" transparent opacity={0.75} roughness={0.08} emissive="#0ea5e9" emissiveIntensity={0.25} depthWrite={false} />
        </mesh>
      </group>
      {/* tanda skala 25/50/75% */}
      {[0.25, 0.5, 0.75].map((f) => (
        <mesh key={f} position={[0, BOT.y0 + BOT.H * f, 0 + BOT.R * 0.99]}>
          <boxGeometry args={[0.16, 0.018, 0.02]} /><meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {/* tutup atas */}
      <mesh position={[0, BOT.y0 + BOT.H + 0.12, 0]} castShadow>
        <cylinderGeometry args={[BOT.R + 0.03, BOT.R + 0.03, 0.16, 28]} /><meshStandardMaterial color="#ff8fb1" roughness={0.5} />
      </mesh>
      {/* tutup bawah (dudukan pipa) */}
      <mesh position={[0, BOT.y0 - 0.1, 0]} castShadow>
        <cylinderGeometry args={[BOT.R + 0.02, BOT.R - 0.08, 0.2, 28]} /><meshStandardMaterial color="#f4f4f0" roughness={0.5} />
      </mesh>
      {/* pipa sedot logam + bola di ujung */}
      <mesh position={[0, (1.12 + BOT.spoutY) / 2, (0 + BOT.spoutZ) / 2]} rotation={[Math.atan2(SPOUT_DZ, SPOUT_DY), 0, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.045, Math.hypot(SPOUT_DY, SPOUT_DZ), 12]} />{metalMat}
      </mesh>
      <mesh position={[0, BOT.spoutY, BOT.spoutZ]} castShadow>
        <sphereGeometry args={[NOZZLE_R, 16, 12]} />{metalMat}
      </mesh>
      {/* pengait logam ke dinding kaca */}
      {[1.75, 2.65].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[BOT.R + 0.02, 0.03, 8, 28]} />{metalMat}
          </mesh>
          <mesh position={[0, y, BOT.clampZ]}><boxGeometry args={[0.09, 0.09, 0.12]} />{metalMat}</mesh>
        </group>
      ))}
      {/* sorotan tutorial */}
      <mesh ref={ring} raycast={nullRay} visible={false} renderOrder={2} position={[0, BOT.y0 + BOT.H / 2 + 0.1, 0]}>
        <cylinderGeometry args={[BOT.R + 0.16, BOT.R + 0.16, BOT.H + 0.7, 28]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* tetesan */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} ref={(el) => { drops.current[i] = el }} visible={false}>
          <sphereGeometry args={[0.045, 8, 8]} /><meshStandardMaterial color="#9bdcff" transparent opacity={0.9} />
        </mesh>
      ))}
      <Html position={[0, BOT.y0 + BOT.H + 0.55, 0]} center distanceFactor={6.5} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={lbl} className="px-2 py-0.5 rounded-full text-[11px] font-bold text-sky-900 shadow whitespace-nowrap select-none" />
      </Html>
    </group>
  )
}



/* ============================== KUACI =============================== */
const SEED_DROP_Y = 3.2   // tinggi awal kuaci saat ditebar
const SEED_REST_Y = 0.06  // kuaci menapak di atas lantai serbuk kayu
function Seed({ seed }) {
  const r = useRef(), yRef = useRef(SEED_DROP_Y), vRef = useRef(0)
  // Posisi & arah awal dipasang sekali lewat ref (BUKAN prop `position`), supaya render ulang <App> tidak pernah
  // mengembalikan kuaci ke ketinggian awal / menggesernya.
  useLayoutEffect(() => {
    if (!r.current) return
    r.current.position.set(seed.x, SEED_DROP_Y, seed.z)
    r.current.rotation.set(0, seed.x * 3, 0)
  }, [seed.x, seed.z])
  useFrame((_, dtRaw) => {
    const g = r.current
    if (!g) return
    if (yRef.current > SEED_REST_Y + 0.001) {
      const dt = Math.min(dtRaw, 0.05)
      vRef.current += 18 * dt // percepatan jatuh (≈ 4 - 9t² seperti sebelumnya)
      yRef.current = Math.max(SEED_REST_Y, yRef.current - vRef.current * dt)
      g.rotation.z += 12 * dt // berputar hanya selama jatuh
    }
    if (yRef.current <= 0.061) { // sudah menapak lantai: diam permanen, rotasi berhenti
      yRef.current = SEED_REST_Y
      g.rotation.z = 0
    }
    g.position.set(seed.x, yRef.current, seed.z)
  })
  return (
    <group ref={r}>
      <mesh castShadow scale={[0.14, 0.09, 0.24]}>
        <sphereGeometry args={[1, 12, 12]} /><meshStandardMaterial color="#4a4a4a" roughness={0.6} />
      </mesh>
      <mesh scale={[0.04, 0.092, 0.245]}>
        <sphereGeometry args={[1, 8, 8]} /><meshStandardMaterial color="#f2efe6" roughness={0.6} />
      </mesh>
    </group>
  )
}

/* ============================ KOTORAN ============================== */
// Butiran kotoran cokelat di lantai kandang. Klik untuk membersihkan (+koin). Area klik dibuat sedikit lebih besar agar mudah ditekan di HP.
function Poop({ poop, onClean, enabled }) {
  const g = useRef(), k = useRef(0)
  useFrame((_, dtRaw) => {
    if (!g.current) return
    k.current = Math.min(1, k.current + Math.min(dtRaw, 0.05) * 5)
    const e = 1 - Math.pow(1 - k.current, 3)
    g.current.scale.setScalar(Math.max(0.01, e))
  })
  return (
    <group
      ref={g} position={[poop.x, 0.04, poop.z]} rotation={[0, poop.ry, 0]} scale={0.01}
      onClick={enabled ? (e) => { e.stopPropagation(); onClean(poop.id) } : undefined}
      onPointerOver={enabled ? () => { document.body.style.cursor = 'pointer' } : undefined}
      onPointerOut={enabled ? () => { document.body.style.cursor = 'auto' } : undefined}
    >
      <mesh castShadow scale={[1.25, 0.8, 1]} position={[0, 0.03, 0]}>
        <sphereGeometry args={[0.1, 10, 10]} /><meshStandardMaterial color="#5b3a21" roughness={0.9} />
      </mesh>
      <mesh castShadow scale={[1.1, 0.75, 0.9]} position={[0.11, 0.015, 0.05]}>
        <sphereGeometry args={[0.07, 10, 10]} /><meshStandardMaterial color="#4a2d18" roughness={0.9} />
      </mesh>
      <mesh castShadow scale={[1, 0.75, 1.1]} position={[-0.08, 0.012, -0.08]}>
        <sphereGeometry args={[0.06, 10, 10]} /><meshStandardMaterial color="#6a4527" roughness={0.9} />
      </mesh>
      {/* area klik transparan */}
      <mesh position={[0, 0.05, 0]} scale={[1, 0.6, 1]}>
        <sphereGeometry args={[0.24, 8, 8]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}

export { SPOUT_DY, SPOUT_DZ, WATER_H, metalMat, WaterBottle, SEED_DROP_Y, SEED_REST_Y, Seed, Poop }
