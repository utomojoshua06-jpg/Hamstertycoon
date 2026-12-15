import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { V } from '../core/util'
import { BC, FW, JC } from '../game/hamsterAI'
import { CAGE_POS, bridgesOpen } from '../game/layout'
import { BumperArena, Cage, FerrisWheel, JetCoaster, LockedPlot, Table, useBeddingTexture } from './Cage'
import { LOW_GFX } from '../core/device'
import { BridgeTunnel, EditLayer, EditOverlay, PropFrame, SlideSet, Trampoline, Tunnel, Wheel } from './Rides'
import { Poop, Seed, WaterBottle } from './Props'
import { HamsterMemo } from './Hamster'

/* ====================== SIKLUS SIANG-MALAM ========================== */
// Diport dari proyek 2.5D: jam nyata -> Pagi (05-11), Siang (11-16), Sore (16-19), Malam (selebihnya).
// Tiap keyframe: jam, warna latar, ambient (warna + intensitas), matahari/bulan (warna + intensitas), env.
// Keyframe 12:00 identik dengan nilai asli <Scene> sebelum siklus ditambahkan.
// Untuk menguji tanpa menunggu: buka halaman dengan ?hour=6, ?hour=12, ?hour=17.5, ?hour=22 dst.
const DN_KEYS = [
  { h: 0,    bg: '#141a38', amb: '#8fa4ff', ai: 0.22, sun: '#9db4ff', si: 0.35, env: 0.30 }, // tengah malam
  { h: 5,    bg: '#2a3358', amb: '#a9b8ff', ai: 0.28, sun: '#b8c4ff', si: 0.45, env: 0.35 }, // menjelang fajar
  { h: 6.5,  bg: '#f7c9a0', amb: '#ffd2b0', ai: 0.42, sun: '#ffb98a', si: 1.30, env: 0.65 }, // matahari terbit
  { h: 8,    bg: '#f8e7cf', amb: '#ffe9cc', ai: 0.52, sun: '#ffe2b8', si: 1.90, env: 0.85 }, // pagi
  { h: 12,   bg: '#f3e3cc', amb: '#ffe9cc', ai: 0.55, sun: '#ffe2b8', si: 2.20, env: 0.90 }, // siang (nilai asli)
  { h: 16,   bg: '#f6dfc0', amb: '#ffe0b8', ai: 0.50, sun: '#ffd9a0', si: 2.00, env: 0.85 }, // sore awal
  { h: 17.5, bg: '#f2b88a', amb: '#ffc79a', ai: 0.42, sun: '#ffa86b', si: 1.50, env: 0.65 }, // sore keemasan
  { h: 19,   bg: '#c98a8a', amb: '#e0a0a0', ai: 0.32, sun: '#e8808a', si: 0.90, env: 0.45 }, // senja
  { h: 20.5, bg: '#2a2a55', amb: '#8fa0ff', ai: 0.25, sun: '#8ea0ff', si: 0.45, env: 0.32 }, // malam
  { h: 24,   bg: '#141a38', amb: '#8fa4ff', ai: 0.22, sun: '#9db4ff', si: 0.35, env: 0.30 },
].map((k) => ({ ...k, bg: new THREE.Color(k.bg), amb: new THREE.Color(k.amb), sun: new THREE.Color(k.sun) }))

const nightFactor = (h) => (h < 5 || h >= 20.5 ? 1 : h < 6.5 ? 1 - (h - 5) / 1.5 : h < 18.5 ? 0 : (h - 18.5) / 2)
const HOUR_STATE = {
  override: (() => { // ?hour=12 mengunci jam; Panel Developer mengubahnya saat runtime (null = jam perangkat)
    try {
      const v = parseFloat(new URLSearchParams(window.location.search).get('hour'))
      return Number.isFinite(v) ? ((v % 24) + 24) % 24 : null
    } catch (e) { return null }
  })(),
}
const clockHour = () => {
  if (HOUR_STATE.override !== null) return HOUR_STATE.override
  const d = new Date()
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}
const MOON_POS = V(-6, 9, 4)

// Isi `o` dengan keadaan cahaya pada jam `h` (interpolasi halus antar keyframe)
function sampleDay(h, o) {
  let i = 1
  while (i < DN_KEYS.length - 1 && h > DN_KEYS[i].h) i++
  const a = DN_KEYS[i - 1], b = DN_KEYS[i]
  const f0 = THREE.MathUtils.clamp((h - a.h) / (b.h - a.h), 0, 1)
  const f = f0 * f0 * (3 - 2 * f0)
  o.bg.copy(a.bg).lerp(b.bg, f)
  o.amb.copy(a.amb).lerp(b.amb, f)
  o.sun.copy(a.sun).lerp(b.sun, f)
  o.ai = a.ai + (b.ai - a.ai) * f
  o.si = a.si + (b.si - a.si) * f
  o.env = a.env + (b.env - a.env) * f
  // Matahari bergeser 06:00 -> 18:00 (siang tepat = posisi asli [7, 11, 6]), lalu berganti ke bulan di malam hari
  const t = THREE.MathUtils.clamp((h - 6) / 12, 0, 1)
  o.pos.set(7 + (0.5 - t) * 16, 5 + 6 * Math.sin(t * Math.PI), 6).lerp(MOON_POS, nightFactor(h))
}

function DayNight({ bgRef, ambRef, sunRef }) {
  const { scene } = useThree()
  const st = useRef(null)
  if (!st.current) {
    const mk = () => ({ bg: new THREE.Color(), amb: new THREE.Color(), sun: new THREE.Color(), ai: 0, si: 0, env: 1, pos: new THREE.Vector3() })
    st.current = { cur: mk(), tgt: mk(), init: false, h: clockHour(), clk: 1 }
  }
  useFrame((_, dtRaw) => {
    const S = st.current, dt = Math.min(dtRaw, 0.1)
    S.clk -= dt
    if (S.clk <= 0) { S.h = clockHour(); S.clk = 1 }
    const c = S.cur, t = S.tgt
    sampleDay(S.h, t)
    const k = S.init ? 1 - Math.exp(-dt * 2.5) : 1 // frame pertama langsung pas, selanjutnya mengalir halus
    S.init = true
    c.bg.lerp(t.bg, k); c.amb.lerp(t.amb, k); c.sun.lerp(t.sun, k)
    c.ai += (t.ai - c.ai) * k; c.si += (t.si - c.si) * k; c.env += (t.env - c.env) * k
    c.pos.lerp(t.pos, k)
    if (bgRef.current) bgRef.current.copy(c.bg)
    if (ambRef.current) { ambRef.current.color.copy(c.amb); ambRef.current.intensity = c.ai }
    if (sunRef.current) { sunRef.current.color.copy(c.sun); sunRef.current.intensity = c.si; sunRef.current.position.copy(c.pos) }
    if ('environmentIntensity' in scene) scene.environmentIntensity = c.env
  })
  return null
}

/* ============================== KAMERA ============================== */
// Geser target & jarak kamera dengan halus saat tombol nomor kandang / "Semua" ditekan (sudut pandang dipertahankan)
const FOCUS_ALL_DIST = 48, FOCUS_ONE_DIST = 26 // jarak zoom kamera (kandang 18x12 & meja 46x34)
const focusGoal = (k) => (k === 'ferris'
  ? { target: V(FW.CX, 4.5, FW.CZ + 2), dist: 30 }
  : k === 'coaster'
  ? { target: V(JC.CX, 3.5, JC.CZ), dist: 34 }
  : k === 'bump'
  ? { target: V(BC.CX, 1.5, BC.CZ), dist: 26 }
  : k === 'all'
  ? { target: V(0, 1.5, 0), dist: FOCUS_ALL_DIST }
  : { target: V(CAGE_POS[k][0], 1.5, CAGE_POS[k][1]), dist: FOCUS_ONE_DIST })

function CameraRig({ focus }) {
  const controls = useThree((st) => st.controls)
  const camera = useThree((st) => st.camera)
  const R = useRef({ t: 0, goal: null, dir: new THREE.Vector3() })
  useEffect(() => {
    if (!controls) return
    const stop = () => { R.current.t = 0 } // pemain mulai menyeret: hentikan animasi
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])
  useEffect(() => {
    if (!focus || !focus.n) return
    R.current.goal = focusGoal(focus.k)
    R.current.t = 2.4
  }, [focus])
  useFrame((_, dtRaw) => {
    const r = R.current
    if (!controls || !r.goal || r.t <= 0) return
    const dt = Math.min(dtRaw, 0.05)
    r.t -= dt
    const k = 1 - Math.exp(-dt * 4)
    r.dir.copy(camera.position).sub(controls.target)
    const dist = r.dir.length()
    r.dir.normalize()
    controls.target.lerp(r.goal.target, k)
    camera.position.copy(controls.target).addScaledVector(r.dir, dist + (r.goal.dist - dist) * k)
    controls.update()
  })
  return null
}

/* ============================== SCENE =============================== */
function Scene({ world, seeds, poops = [], hamsters, unlockedBridges, hasTrampoline = false, hasFerris = false, hasCoaster = false, hasBump = false, cos = null, trampLevel = 1, onEat, onEarn, onFun, onWear, onDrink, onPoop, onCleanPoop, onRefill, selected, onSelect, labelMode, cageCount, onCage, focus, camTarget, epoch, tutStep = 0, edit = { on: false, sel: null, select: () => {} } }) {
  const bgRef = useRef(), ambRef = useRef(), sunRef = useRef()
  const dragApi = useRef(null)
  const hamPosRef = useRef({}) // posisi/radius semua hamster, dibaca bersama untuk pemisahan antar-hamster
  const E = { ...edit, begin: (sl, ev) => dragApi.current && dragApi.current.begin(sl, ev) } // begin = mulai drag item (kamera terkunci selama drag)
  const tex = useBeddingTexture((cos && cos.equipped.floor) || 'chips') // kosmetik Tema Lantai
  return (
    <>
      <color ref={bgRef} attach="background" args={['#f3e3cc']} />
      <DayNight bgRef={bgRef} ambRef={ambRef} sunRef={sunRef} />
      <ambientLight ref={ambRef} intensity={0.55} color="#ffe9cc" />
      <directionalLight
        ref={sunRef} position={[7, 11, 6]} intensity={2.2} color="#ffe2b8" castShadow
        shadow-mapSize={LOW_GFX ? [1024, 1024] : [4096, 4096]} shadow-bias={-0.0004}
        shadow-camera-left={-28} shadow-camera-right={28}
        shadow-camera-top={28} shadow-camera-bottom={-28}
        shadow-camera-near={1} shadow-camera-far={60}
      />
      {/* Environment tanpa unduhan HDR agar jalan offline */}
      <Environment resolution={256} environmentIntensity={0.9}>
        <Lightformer form="rect" intensity={2.5} color="#fff1dd" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#ffd9b0" position={[-9, 3, 4]} rotation-y={Math.PI / 2} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#cfe4ff" position={[9, 3, -4]} rotation-y={-Math.PI / 2} scale={[10, 6, 1]} />
      </Environment>

      <CameraRig focus={focus} />
      <Table />
      {hasFerris && <FerrisWheel world={world} />}
      {hasCoaster && <JetCoaster world={world} />}
      {hasBump && <BumperArena world={world} />}
      {CAGE_POS.map(([cx, cz], k) => (k < cageCount ? (
        <group key={k} position={[cx, 0, cz]}>
          <Cage tex={tex} />
          <PropFrame k={k} type="slide" edit={E}><SlideSet /></PropFrame>
          <PropFrame k={k} type="wheel" edit={E}><Wheel world={world} idx={k} /></PropFrame>
          <PropFrame k={k} type="tunnel" edit={E}><Tunnel k={k} /></PropFrame>
          {hasTrampoline && <PropFrame k={k} type="trampoline" edit={E}><Trampoline world={world} idx={k} level={trampLevel} /></PropFrame>}
          <PropFrame k={k} type="bottle" edit={E}><WaterBottle world={world} k={k} onRefill={onRefill} hl={tutStep === 4 && k === 0} /></PropFrame>
          <EditOverlay k={k} edit={E} />
        </group>
      ) : <LockedPlot key={k} pos={[cx, 0, cz]} />))}
      {bridgesOpen(cageCount, unlockedBridges).map((b) => <BridgeTunnel key={`${b.a}-${b.b}`} bridge={b} edit={E} />)}
      <EditLayer edit={E} dragApi={dragApi} />
      {seeds.map((s) => <Seed key={s.id} seed={s} />)}
      {poops.map((p) => <Poop key={p.id} poop={p} onClean={onCleanPoop} enabled={!edit.on} />)}
      {hamsters.map((h) => (
        <HamsterMemo key={`${epoch}-${h.id}`} data={h} world={world} onEat={onEat} onEarn={onEarn} onFun={onFun} onWear={onWear} onDrink={onDrink} onPoop={onPoop} posRef={hamPosRef}
          selected={selected === h.id} onSelect={edit.on ? () => {} : onSelect} labelMode={labelMode} onCage={onCage} tutHl={tutStep === 1 && (h.cageIndex ?? 0) === 0} />
      ))}

      {!LOW_GFX && <ContactShadows position={[0, 0.02, 0]} opacity={0.45} scale={[44, 32]} blur={2.2} far={2.5} resolution={1024} />}
      <OrbitControls
        makeDefault enableDamping enablePan screenSpacePanning={false}
        target={camTarget} minDistance={7} maxDistance={58}
        minPolarAngle={0.15} maxPolarAngle={Math.PI / 2.1}
      />
    </>
  )
}

export { DN_KEYS, nightFactor, HOUR_STATE, clockHour, MOON_POS, sampleDay, DayNight, FOCUS_ALL_DIST, FOCUS_ONE_DIST, focusGoal, CameraRig, Scene }
