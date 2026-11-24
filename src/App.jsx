import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Environment, Lightformer, ContactShadows, Html, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { speciesVisual, AGE_SCALE, SPECIES50, SPECIES_BY_CODE, TIERS, STAGE_MS, stageFromBornAt } from './data/species50'
import {
  TICK_MS, BREED_CD_MS, BREEDS_MAX, BRUSH_COST, BRUSH_GAIN, MED_COST,
  CAGE_MAX, CAGE_CAP_BONUS, CAGE_PRICES, capacityFor,
  RARITY, BREED_LABEL, TRAIT_INFO, STAGE_INFO,
  makeHamster, serializeHamster, normalizeHamster, tickHamster, eatEffect, speedMul, chaseBoost,
  stageProgress, breedFee, breedBlock, isInbred, rollOffspring, isBreedReady, sellValue, statusIcons,
  pickName, fmtDur, BRIDGE_PRICES, SPRINKLE_COST, applyRideWear, deathCause, isDead,
} from './data/gameplay'


/* =====================================================================
   HAMSTER TYCOON 3D LAB
   React + Vite + Tailwind + three / @react-three/fiber / @react-three/drei
   ===================================================================== */

/* ---------------------------- Util ---------------------------------- */
const rnd = (a, b) => a + Math.random() * (b - a)
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const angDiff = (t, y) => ((t - y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
const GY = 0.03 // tinggi telapak kaki di atas lantai serbuk kayu

// Jam permainan untuk umur & jeda kawin. Untuk menguji tahap umur tanpa menunggu berjam-jam,
// buka halaman dengan ?agespeed=600 (1 detik nyata = 10 menit umur). Default 1 = waktu nyata.
const AGE_SPEED = (() => {
  try {
    const v = parseFloat(new URLSearchParams(window.location.search).get('agespeed'))
    return Number.isFinite(v) && v >= 1 ? Math.min(v, 3600) : 1
  } catch (e) { return 1 }
})()
const T0 = Date.now()
const gameNow = () => T0 + (Date.now() - T0) * AGE_SPEED
const spawnSpot = () => [rnd(-3.5, 3.2), 0, rnd(-1.5, 1.3)]

/* ------------------------ Efek suara (Web Audio) -------------------- */
const audio = { ctx: null, on: true, last: 0 }
function initAudio() {
  try {
    if (!audio.ctx) {
      const C = window.AudioContext || window.webkitAudioContext
      audio.ctx = new C()
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume()
  } catch (e) { /* audio tidak tersedia */ }
}
function chirp(voice = 1) {
  const ctx = audio.ctx
  if (!ctx || !audio.on || ctx.state !== 'running') return
  if (ctx.currentTime - audio.last < 0.35) return
  audio.last = ctx.currentTime
  const n = 2 + Math.floor(Math.random() * 2)
  for (let i = 0; i < n; i++) {
    const t0 = ctx.currentTime + i * 0.11
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    const f = (1700 + Math.random() * 500) * voice
    o.type = 'sine'
    o.frequency.setValueAtTime(f, t0)
    o.frequency.exponentialRampToValueAtTime(f * 1.5, t0 + 0.06)
    o.frequency.exponentialRampToValueAtTime(f * 1.1, t0 + 0.1)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11)
    o.connect(g).connect(ctx.destination)
    o.start(t0)
    o.stop(t0 + 0.13)
  }
}

/* ------------------------- Jalur / kurva 3D -------------------------- */
const catmull = (pts) => new THREE.CatmullRomCurve3(pts, false, 'centripetal')

// Tangga -> platform (posisi telapak kaki hamster)
const CLIMB = catmull([
  V(-5, GY, 3.1),
  ...[0, 1, 2, 3, 4].map((i) => V(-5, (i + 1) * 0.35, 2.4 - i * 0.65)),
  V(-5, 2.1, -0.9), V(-5, 2.1, -1.5), V(-4.4, 2.1, -1.5),
])
// Sumbu tabung perosotan (visual) dan jalur hamster di dalamnya
const SLIDE_AXIS_PTS = [
  V(-4.4, 2.52, -1.5), V(-3.5, 2.35, -1.5), V(-2.6, 1.6, -1.9),
  V(-1.6, 0.95, -2.7), V(-0.6, 0.6, -2.9), V(0.6, 0.5, -2.6),
]
const SLIDE_AXIS = catmull(SLIDE_AXIS_PTS)
const SLIDE = catmull(SLIDE_AXIS_PTS.map((p) => p.clone().add(V(0, -0.42, 0))))
// Terowongan
const TUN_PTS = [V(-3.2, 0.66, 2.9), V(-1.8, 0.66, 1.9), V(0.2, 0.66, 2.4), V(1.8, 0.66, 3.1), V(3.0, 0.66, 2.6)]
const TUN_AXIS = catmull(TUN_PTS)
const TUN_F = catmull(TUN_PTS.map((p) => V(p.x, GY, p.z)))
const TUN_B = catmull(TUN_PTS.map((p) => V(p.x, GY, p.z)).reverse())

/* ------------- Layout 4 kandang (grid 2x2) di satu meja ------------- */
// Semua koordinat wahana di atas bersifat LOKAL (pusat kandang = 0,0). Tiap kandang punya salinan
// wahana sendiri yang digeser ke pusatnya; kurva hamster di-offset lewat shiftCurve.
const CAGE_W = 12, CAGE_D = 8, CAGE_H = 5
const CAGE_POS = [[-7.25, 5.25], [7.25, 5.25], [-7.25, -5.25], [7.25, -5.25]] // 1 KiriDepan, 2 KananDepan, 3 KiriBelakang, 4 KananBelakang
const CAGE_NAMES = ['Kiri-Depan', 'Kanan-Depan', 'Kiri-Belakang', 'Kanan-Belakang']
const cageCenter = (k) => ({ x: CAGE_POS[k][0], z: CAGE_POS[k][1] })
const cageAt = (x, z) => (z < 0 ? 2 : 0) + (x > 0 ? 1 : 0) // kandang tempat titik dunia (x,z) berada
const shiftCurve = (c, dx, dz) => catmull(c.points.map((p) => V(p.x + dx, p.y, p.z + dz)))
const CAGE_CURVES = CAGE_POS.map(([dx, dz]) => ({
  CLIMB: shiftCurve(CLIMB, dx, dz), SLIDE: shiftCurve(SLIDE, dx, dz),
  TUN_F: shiftCurve(TUN_F, dx, dz), TUN_B: shiftCurve(TUN_B, dx, dz),
}))

// Terowongan penghubung: mulut (la/lb, koordinat lokal) berada 0,5 unit di dalam dinding kandang a / b
const mkBridge = (a, b, la, lb) => {
  const A = V(CAGE_POS[a][0] + la[0], GY, CAGE_POS[a][1] + la[1])
  const B = V(CAGE_POS[b][0] + lb[0], GY, CAGE_POS[b][1] + lb[1])
  const M = A.clone().lerp(B, 0.5)
  return {
    id: `${a}-${b}`, a, b, A, B,
    axis: catmull([A, M, B].map((p) => V(p.x, 0.66, p.z))), // sumbu tabung visual
    fwd: catmull([A, M, B]), back: catmull([B, M, A]),     // jalur kaki hamster a->b dan b->a
  }
}
const BRIDGES = [
  mkBridge(0, 1, [5.5, 3.35], [-5.5, 3.35]),   // 1 <-> 2: horizontal, sisi depan
  mkBridge(0, 2, [-4.5, -3.5], [-4.5, 3.5]),   // 1 <-> 3: vertikal, sisi kiri
  mkBridge(1, 3, [4.5, -3.5], [4.5, 3.5]),     // 2 <-> 4: vertikal, sisi kanan
  mkBridge(2, 3, [5.5, -3.35], [-5.5, -3.35]), // 3 <-> 4: horizontal, sisi belakang
]
// Hanya terowongan yang sudah DIBELI (`ub` = unlockedBridges) dan kedua kandangnya terbuka yang dianggap ada
const bridgesOpen = (n, ub = []) => BRIDGES.filter((b) => b.a < n && b.b < n && ub.includes(b.id))
// Jembatan dari kandang k menuju kandang j: { mouth (titik masuk di kandang k), curve }
const bridgeTo = (k, j) => {
  const br = BRIDGES.find((b) => (b.a === k && b.b === j) || (b.a === j && b.b === k))
  if (!br) return null
  return br.a === k ? { mouth: br.A, curve: br.fwd } : { mouth: br.B, curve: br.back }
}
const neighborsOf = (k, n, ub) => bridgesOpen(n, ub).filter((b) => b.a === k || b.b === k).map((b) => (b.a === k ? b.b : b.a))

/* ------------------- Katalog spesies & ekonomi ----------------------- */
// scale   : pengali ukuran (dibungkus DI LUAR root HamsterModel, jadi skala dasar model tidak berubah)
// tint    : pengali warna material (tekstur .glb tetap terlihat)
// emissive/glow : warna & intensitas cahaya material
// code    : kode spesies di data/species50.js -> tint/emissive/glow/baseScale diambil dari sana
//           (hapus `code` untuk memakai nilai tint/emissive/glow/scale di baris ini)
// stage   : tahap umur (baby | juvenile | adult | senior). Sekarang dihitung dari `bornAt` tiap hamster
//           (lihat `views` di <App>), bukan ditulis di katalog ini
// rate    : pengali pendapatan koin;  price : harga adopsi (0 = hamster awal)
// CATATAN Tahap 2: katalog ini hanya dipakai sebagai hamster awal & migrasi save v1. Adopsi sekarang
//           lewat panel "Ensiklopedia & Toko 50 Spesies" (harga per tier ada di RARITY, data/gameplay.js).
const SPECIES_CATALOG = [
  { id: 'churro', code: 'c10', name: 'Churro', species: 'Golden Syrian', start: [-1, 0, 0.6], yaw: 0.6, voice: 1.0,
    scale: 1.05, tint: '#ffe3bd', emissive: '#000000', glow: 0, rate: 1, price: 0 },
  { id: 'cosmic', code: 'l1', name: 'Cosmic Galaxy', species: 'Dwarf Campbell', start: [1.6, 0, -0.4], yaw: -1.2, voice: 1.2,
    scale: 0.9, tint: '#c5b8ff', emissive: '#6e44ff', glow: 0.25, rate: 2, price: 0 },
  { id: 'mochi', code: 'r1', name: 'Sakura Mochi', species: 'Roborovski', start: [0, 0, 1.1], yaw: 2.4, voice: 1.4,
    scale: 0.78, tint: '#ffc9de', emissive: '#ff6b9d', glow: 0.1, rate: 3, price: 0 },
  { id: 'matcha', code: 'r2', name: 'Matcha Jade', species: 'Emerald Dragon', start: [-2.2, 0, 0.2], yaw: 1.2, voice: 0.85,
    scale: 1.12, tint: '#a8ffd6', emissive: '#10b981', glow: 0.2, rate: 5, price: 150 },
  { id: 'honey', code: 'e6', name: 'Honey Amber', species: 'Siberian Pearl', start: [2.4, 0, 1.0], yaw: -2.0, voice: 1.5,
    scale: 0.85, tint: '#ffd166', emissive: '#f59e0b', glow: 0.15, rate: 8, price: 350 },
]
const DEFAULT_UNLOCKED = SPECIES_CATALOG.filter((s) => s.price === 0).map((s) => s.id)

// Wahana: base = koin dasar per aksi (sebelum dikali rate hamster & level)
const RIDES = {
  wheel: { label: 'Roda Putar', icon: '🎡', mult: 1, base: 1, unit: 'tiap 2 detik berlari' },
  slide: { label: 'Perosotan', icon: '🎢', mult: 1.5, base: 4, unit: 'per luncuran selesai' },
  tunnel: { label: 'Terowongan', icon: '🚇', mult: 2, base: 2, unit: 'per lintasan' },
}
const MAX_LEVEL = 5
const SEED_COIN = 2 // koin dasar per kuaci yang dimakan (dikali rate hamster)
const UPGRADE_BASE = [120, 300, 750, 1800] // biaya Lv1→2, 2→3, 3→4, 4→5 (dikali mult wahana)
const upgradeCost = (key, lv) => (lv >= MAX_LEVEL ? null : Math.round(UPGRADE_BASE[lv - 1] * RIDES[key].mult))

/* --------------------------- Simpan progres -------------------------- */
// v2: hamster disimpan per ekor (umur, lapar, kebersihan, sakit, sifat, silsilah) + koleksi spesies.
// Save v1 (coins/unlocked/levels) otomatis dimigrasi: hamster yang dimiliki diubah jadi hamster dewasa.
const SAVE_KEY = 'hamsterTycoon3D.save.v2'
const SAVE_KEY_V1 = 'hamsterTycoon3D.save.v1'
const DEFAULT_LEVELS = { wheel: 1, slide: 1, tunnel: 1 }

// Hamster dari katalog lama (nama, spesies, rate & nada suara lama dipertahankan)
const fromLegacy = (s) => ({
  ...makeHamster({ id: s.id, name: s.name, code: s.code, rate: s.rate, voice: s.voice }),
  start: s.start, yaw: s.yaw,
})
// Tambahkan data runtime (posisi awal & arah hadap); tidak disimpan ke localStorage
const withRuntime = (h, cages = CAGE_MAX) => ({
  ...h, start: h.start || spawnSpot(), yaw: h.yaw ?? rnd(-3, 3),
  cageIndex: Math.min(h.cageIndex ?? 0, cages - 1), // `start` bersifat lokal terhadap kandang ini
})

const levelsOf = (src) => {
  const lv = (k) => Math.min(MAX_LEVEL, Math.max(1, Math.floor(src && src[k]) || 1))
  return { wheel: lv('wheel'), slide: lv('slide'), tunnel: lv('tunnel') }
}
const coinsOf = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 50)
const deathsOf = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
// Terowongan yang sudah dibeli: hanya ID valid dan kedua kandangnya terbuka
const bridgesOf = (src, cages) => [...new Set(Array.isArray(src) ? src : [])]
  .filter((id) => BRIDGES.some((b) => b.id === id && b.a < cages && b.b < cages))

function defaultSave() {
  const hamsters = SPECIES_CATALOG.filter((s) => s.price === 0).map(fromLegacy)
  return { coins: 50, levels: { ...DEFAULT_LEVELS }, hamsters, seen: hamsters.map((h) => h.code), eaten: 0, nextId: 1, cageCount: 1, deaths: 0, unlockedBridges: [] }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw) {
      const d = JSON.parse(raw)
      const cageCount = Math.min(CAGE_MAX, Math.max(1, Math.floor(d.cageCount) || 1))
      const seenIds = new Set()
      const hamsters = (Array.isArray(d.hamsters) ? d.hamsters : [])
        .map((r) => normalizeHamster(r, Date.now()))
        .filter((h) => h && !seenIds.has(h.id) && seenIds.add(h.id))
        .slice(0, capacityFor(cageCount))
        .map((h) => withRuntime(h, cageCount))
      if (!hamsters.length) return { ...defaultSave(), coins: coinsOf(d.coins), levels: levelsOf(d.levels), deaths: deathsOf(d.deaths) }
      const maxN = hamsters.reduce((m, h) => Math.max(m, parseInt(/^H(\d+)$/.exec(h.id)?.[1] || '0', 10)), 0)
      return {
        coins: coinsOf(d.coins),
        levels: levelsOf(d.levels),
        hamsters,
        seen: [...new Set([...(Array.isArray(d.seen) ? d.seen : []), ...hamsters.map((h) => h.code)])].filter((c) => SPECIES_BY_CODE[c]),
        eaten: Number.isFinite(d.eaten) && d.eaten >= 0 ? Math.floor(d.eaten) : 0,
        nextId: Math.max(Math.floor(d.nextId) || 1, maxN + 1),
        cageCount,
        deaths: deathsOf(d.deaths),
        unlockedBridges: bridgesOf(d.unlockedBridges, cageCount),
      }
    }
    const old = localStorage.getItem(SAVE_KEY_V1)
    if (old) {
      const d = JSON.parse(old)
      const owned = (Array.isArray(d.unlocked) ? d.unlocked : []).filter((id) => SPECIES_CATALOG.some((s) => s.id === id))
      const ids = [...new Set([...DEFAULT_UNLOCKED, ...owned])]
      const hamsters = SPECIES_CATALOG.filter((s) => ids.includes(s.id)).map(fromLegacy)
      return { coins: coinsOf(d.coins), levels: levelsOf(d.levels), hamsters, seen: hamsters.map((h) => h.code), eaten: 0, nextId: 1, cageCount: 1, deaths: 0, unlockedBridges: [] }
    }
  } catch (e) { /* data rusak: mulai baru */ }
  return defaultSave()
}

/* ========================== MODEL HAMSTER ============================
   Model prosedural. Untuk mengganti dengan .glb dari Tripo AI:
   1) Letakkan file di /public/models/hamster.glb
   2) import { useGLTF } from '@react-three/drei'
   3) Ganti isi <HamsterModel> dengan:

      const { scene } = useGLTF('/models/hamster.glb')
      const clone = useMemo(() => scene.clone(true), [scene])
      useFrame(...)   // pakai nilai `anim.current` (speed, slide, eat, hop)
      return <group ref={root}><primitive object={clone} scale={0.8} /></group>

   Kontrak model: berdiri di y=0, menghadap sumbu +Z. Komponen <Hamster>
   (AI, gerak, kurva, label) TIDAK perlu diubah. `anim.current` berisi:
   speed (frekuensi kaki, 0 = diam), slide (pose meluncur),
   eat (mengunyah), hop (lompatan kecil saat diklik, 1 -> 0).
   ===================================================================== */
const Ball = ({ p = [0, 0, 0], s = [1, 1, 1], c, glow = 0, shiny = false, meshRef, rough = 0.95 }) => (
  <mesh ref={meshRef} position={p} scale={s} castShadow>
    <sphereGeometry args={[1, 24, 20]} />
    {shiny
      ? <meshPhysicalMaterial color={c} roughness={0.05} clearcoat={1} />
      : <meshStandardMaterial color={c} roughness={rough} emissive={c} emissiveIntensity={glow} />}
  </mesh>
)

function HamsterModel({ anim, species }) {
  const root = useRef()
  const phase = useRef(0)
  const { scene } = useGLTF('/models/hamster.glb')
  // Identitas visual 3D dari katalog species50 (fallback ke tint/emissive/glow/scale lama jika tanpa `code`)
  const vis = useMemo(() => speciesVisual(species), [species])

  // Uniforms shader per instance hamster agar tiap hamster bergerak independen
  const uniforms = useMemo(
    () => ({
      uPhase: { value: 0 },
      uStride: { value: 0 },
      uMinY: { value: 0 },
      uHeight: { value: 1 },
    }),
    []
  )

  const clone = useMemo(() => {
    const tintColor = new THREE.Color(vis.tint)
    const c = scene.clone(true)

    // Putar dan skala dulu agar koordinat lokalnya rapi
    c.rotation.y = 0
    const box = new THREE.Box3().setFromObject(c)
    const size = box.getSize(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const targetScale = 0.95 / maxDim
    c.scale.setScalar(targetScale)

    const scaledBox = new THREE.Box3().setFromObject(c)
    const center = scaledBox.getCenter(new THREE.Vector3())
    c.position.set(-center.x, -scaledBox.min.y + 0.14, -center.z)
    c.updateMatrixWorld(true)

    // Hitung batas tinggi mesh untuk mendeteksi area 4 telapak kaki di shader
    let minY = Infinity
    let maxY = -Infinity
    c.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true
        child.receiveShadow = true
        child.geometry.computeBoundingBox()
        if (child.geometry.boundingBox) {
          minY = Math.min(minY, child.geometry.boundingBox.min.y)
          maxY = Math.max(maxY, child.geometry.boundingBox.max.y)
        }

        // Clone material & suntikkan animasi langkah kaki langsung di GPU
        child.material = child.material.clone()

        // Identitas spesies: kalikan warna (tekstur .glb tetap terlihat) + cahaya emissive
        const m = child.material
        if (m.color) m.color.multiply(tintColor)
        if (m.emissive && vis.glow > 0) {
          m.emissive.set(vis.emissive)
          m.emissiveIntensity = vis.glow
        }
        child.material.onBeforeCompile = (shader) => {
          shader.uniforms.uPhase = uniforms.uPhase
          shader.uniforms.uStride = uniforms.uStride
          shader.uniforms.uMinY = uniforms.uMinY
          shader.uniforms.uHeight = uniforms.uHeight

          shader.vertexShader =
            `
            uniform float uPhase;
            uniform float uStride;
            uniform float uMinY;
            uniform float uHeight;
            ` + shader.vertexShader

          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            float relY = clamp((transformed.y - uMinY) / max(0.001, uHeight), 0.0, 1.0);
            float footWeight = max(0.0, 1.0 - relY / 0.26);
            if (footWeight > 0.0) {
              float w2 = footWeight * footWeight;
              // Gerakan langkah kaki diagonal bergantian (kiri-depan & kanan-belakang)
              float diag = (transformed.x >= 0.0 ? 1.0 : -1.0) * (transformed.z >= 0.0 ? 1.0 : -1.0);
              float stepWave = sin(uPhase) * diag;
              transformed.z += stepWave * uStride * w2;
              transformed.y += max(0.0, stepWave) * uStride * 0.65 * w2;
            }
            `
          )
        }
      }
    })

    uniforms.uMinY.value = isFinite(minY) ? minY : 0
    uniforms.uHeight.value = isFinite(maxY - minY) && maxY > minY ? maxY - minY : 1

    return c
  }, [scene, uniforms, vis.tint, vis.emissive, vis.glow])

  useFrame((state, dt) => {
    const a = anim.current
    const t = state.clock.elapsedTime
    const moving = a.speed > 0.1
    phase.current += dt * a.speed * 1.5

    // Update parameter gerakan kaki di GPU
    uniforms.uPhase.value = phase.current
    uniforms.uStride.value = a.slide ? 0 : Math.min(a.speed / 12, 1) * 0.09

    const bounce = moving ? Math.abs(Math.sin(phase.current)) * 0.045 : 0
    const hopY = a.hop > 0 ? Math.sin(a.hop * Math.PI) * 0.28 : 0
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt * 2.6)

    if (root.current) {
      root.current.position.y = bounce + hopY
      // Goyangan badan kanan-kiri (waddle) & efek kenyal squash-stretch
      root.current.rotation.z = moving ? Math.sin(phase.current) * 0.09 : 0
      root.current.rotation.x = a.slide ? -0.25 : a.eat ? Math.sin(t * 16) * 0.09 : 0

      const breath = 1 + Math.sin(t * 2.5) * 0.02
      const stretch = moving ? 1 + Math.abs(Math.sin(phase.current)) * 0.045 : breath
      const invSqrt = 1 / Math.sqrt(stretch)
      root.current.scale.set(invSqrt, stretch, invSqrt)
    }
  })

  return (
    <group scale={vis.baseScale * (AGE_SCALE[species.stage] ?? 1)}>
      <group ref={root}>
        <primitive object={clone} />
      </group>
    </group>
  )
}

/* ============================= KANDANG ============================== */
function useBeddingTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const x = c.getContext('2d')
    x.fillStyle = '#e8c89b'
    x.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 900; i++) {
      x.strokeStyle = `hsl(${28 + Math.random() * 10},${55 + Math.random() * 20}%,${58 + Math.random() * 26}%)`
      x.lineWidth = 1 + Math.random() * 2
      const px = Math.random() * 256, py = Math.random() * 256, a = Math.random() * Math.PI
      x.beginPath()
      x.moveTo(px, py)
      x.quadraticCurveTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6, px + Math.cos(a) * 12, py + Math.sin(a) * 10)
      x.stroke()
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(6, 4)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [])
}

const wood = <meshStandardMaterial color="#8a5a2f" roughness={0.7} />
const glassMat = (
  <meshPhysicalMaterial color="#e8f6ff" transparent opacity={0.14} roughness={0.04} metalness={0}
    ior={1.49} clearcoat={1} clearcoatRoughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
)

// Meja besar untuk grid 2x2 (4 kandang 12x8 + celah 2,5)
function Table() {
  return (
    <mesh position={[0, -0.6, 0]} receiveShadow>
      <boxGeometry args={[30, 0.6, 22]} />
      <meshStandardMaterial color="#a9784a" roughness={0.8} />
    </mesh>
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

/* ====================== PEROSOTAN + TANGGA ========================== */
function SlideSet() {
  const tube = useMemo(() => new THREE.TubeGeometry(SLIDE_AXIS, 90, 0.55, 24, false), [])
  return (
    <group>
      {[0, 1, 2, 3, 4].map((i) => {
        const h = (i + 1) * 0.35
        return (
          <mesh key={i} position={[-5, h / 2, 2.4 - i * 0.65]} castShadow receiveShadow>
            <boxGeometry args={[1.2, h, 0.65]} />
            <meshStandardMaterial color="#d9a066" roughness={0.75} />
          </mesh>
        )
      })}
      <mesh position={[-5, 1.95, -1.5]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.3, 1.6]} />
        <meshStandardMaterial color="#c08a54" roughness={0.7} />
      </mesh>
      {[-5.7, -4.3].map((x) => (
        <mesh key={x} position={[x, 0.9, -2.2]} castShadow>
          <boxGeometry args={[0.2, 1.8, 0.2]} />{wood}
        </mesh>
      ))}
      <mesh geometry={tube}>
        <meshPhysicalMaterial color="#bfe3ff" transparent opacity={0.35} roughness={0.05} clearcoat={1}
          iridescence={1} iridescenceIOR={1.6} iridescenceThicknessRange={[200, 700]}
          side={THREE.DoubleSide} depthWrite={false} />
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
  const R = 1.4
  return (
    <group position={[4.5, 1.45, -2]}>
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

/* ============================ TEROWONGAN ============================ */
function Tunnel() {
  const tube = useMemo(() => new THREE.TubeGeometry(TUN_AXIS, 80, 0.62, 24, false), [])
  const rings = useMemo(() => [0, 1].map((u) => {
    const p = TUN_AXIS.getPointAt(u), t = TUN_AXIS.getTangentAt(u)
    return { p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t) }
  }), [])
  return (
    <group>
      <mesh geometry={tube}>
        <meshPhysicalMaterial color="#d8f1ff" transparent opacity={0.28} roughness={0.04} clearcoat={1}
          side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {rings.map((r, i) => (
        <mesh key={i} position={r.p} quaternion={r.q} castShadow>
          <torusGeometry args={[0.62, 0.07, 12, 32]} />{wood}
        </mesh>
      ))}
    </group>
  )
}

/* ===================== TEROWONGAN ANTAR-KANDANG ===================== */
function BridgeTunnel({ bridge }) {
  const tube = useMemo(() => new THREE.TubeGeometry(bridge.axis, 48, 0.62, 24, false), [bridge])
  // cincin kayu di kedua mulut (dalam kandang) dan tepat di dinding kaca masing-masing kandang
  const rings = useMemo(() => [0, 0.143, 0.857, 1].map((u) => {
    const p = bridge.axis.getPointAt(u), t = bridge.axis.getTangentAt(u)
    return { p, q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t) }
  }), [bridge])
  return (
    <group>
      <mesh geometry={tube}>
        <meshPhysicalMaterial color="#d8f1ff" transparent opacity={0.28} roughness={0.04} clearcoat={1}
          side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {rings.map((r, i) => (
        <mesh key={i} position={r.p} quaternion={r.q} castShadow>
          <torusGeometry args={[0.62, 0.07, 12, 32]} />{wood}
        </mesh>
      ))}
    </group>
  )
}

/* ============================== KUACI =============================== */
function Seed({ seed }) {
  const r = useRef(), t0 = useRef(null)
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime
    const t = clock.elapsedTime - t0.current
    r.current.position.y = Math.max(0.08, 4 - 9 * t * t)
    if (t < 0.8) r.current.rotation.z += 0.2
  })
  return (
    <group ref={r} position={[seed.x, 4, seed.z]} rotation={[0, seed.x * 3, 0]}>
      <mesh castShadow scale={[0.14, 0.09, 0.24]}>
        <sphereGeometry args={[1, 12, 12]} /><meshStandardMaterial color="#4a4a4a" roughness={0.6} />
      </mesh>
      <mesh scale={[0.04, 0.092, 0.245]}>
        <sphereGeometry args={[1, 8, 8]} /><meshStandardMaterial color="#f2efe6" roughness={0.6} />
      </mesh>
    </group>
  )
}

/* ============================ AI HAMSTER ============================ */
const wanderPlan = (k = 0) => {
  const C = cageCenter(k)
  return [
    { t: 'goto', x: C.x + rnd(-3.5, 3.2), z: C.z + rnd(-1.5, 1.3), spd: rnd(0.9, 1.5) },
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

// Pindah kandang: jalan ke mulut terowongan penghubung, lintasi kurva, lalu `cage` hamster diperbarui
function switchPlan(W, k, to) {
  const nb = neighborsOf(k, W.cageCount, W.bridges)
  if (!nb.length) return wanderPlan(k)
  const j = to != null && nb.includes(to) ? to : nb[Math.floor(Math.random() * nb.length)]
  const br = bridgeTo(k, j)
  return [
    { t: 'goto', x: br.mouth.x, z: br.mouth.z, spd: 1.8 },
    { t: 'curve', c: br.curve, spd: 1.5, cage: j },
    { t: 'wait', d: rnd(0.4, 1.2) },
  ]
}

function buildPlan(type, W, id) {
  const me = W.ham[id]
  const k = W.cageOf[id] ?? 0
  const C = cageCenter(k), CV = CAGE_CURVES[k]
  const isRide = type === 'slide' || type === 'wheel' || type === 'tunnel'
  if (me && isRide && me.isSick) return restPlan()
  if (me && isRide && me.stage === 'baby') return wanderPlan(k)
  if (type === 'switchCage') return switchPlan(W, k)
  if (type === 'slide') {
    return [
      { t: 'goto', x: C.x - 5, z: C.z + 3.1, spd: 2 },
      { t: 'curve', c: CV.CLIMB, spd: 1.1 },
      { t: 'curve', c: CV.SLIDE, spd: 2.2, slide: true, reward: 'slide' },
      { t: 'wait', d: 0.8 },
    ]
  }
  if (type === 'wheel') {
    if (W.wheels[k].occ && W.wheels[k].occ !== id) return wanderPlan(k)
    return [
      { t: 'goto', x: C.x + 3.1, z: C.z - 2, spd: 1.8 },
      { t: 'goto', x: C.x + 4.5, z: C.z - 2, spd: 1.2 },
      { t: 'wheel', d: rnd(7, 10) },
      { t: 'goto', x: C.x + 3.0, z: C.z - 1.2, spd: 1.3 },
      { t: 'wait', d: 1 },
    ]
  }
  if (type === 'tunnel') {
    const c = Math.random() < 0.5 ? CV.TUN_F : CV.TUN_B
    const st = c.getPointAt(0)
    return [
      { t: 'goto', x: st.x, z: st.z, spd: 1.8 },
      { t: 'curve', c, spd: 1.5, reward: 'tunnel' },
      { t: 'wait', d: 1 },
    ]
  }
  if (type === 'seeds') {
    const sd = pickSeed(W, id, k)
    // Hamster lapar atau berkepribadian Rakus berlari lebih kencang mengejar kuaci
    if (sd) return [{ t: 'goto', x: sd.x, z: sd.z, spd: 2.2 * chaseBoost(me), seed: sd.id }, { t: 'eat', id: sd.id }]
    // Tidak ada kuaci tersisa di kandang ini: hamster tidak menyeberang demi kuaci kandang lain
  }
  return wanderPlan(k)
}

const freeWheel = (W, id) => W.wheels.forEach((w) => { if (w.occ === id) w.occ = null })

function Hamster({ data, world, onEat, onEarn, onFun, onWear, selected, onSelect, onCage, labelMode = 'all' }) {
  const showFull = labelMode === 'all' || (labelMode === 'selected' && selected)
  const showMini = labelMode === 'selected' && !selected
  const g = useRef(), emo = useRef(), pop = useRef(), badge = useRef()
  const anim = useRef({ speed: 0, slide: false, eat: false, hop: 0 })
  const S = useRef(null)
  if (!S.current) {
    S.current = {
      pos: new THREE.Vector3(data.start[0] + cageCenter(data.cageIndex ?? 0).x, data.start[1], data.start[2] + cageCenter(data.cageIndex ?? 0).z),
      cage: data.cageIndex ?? 0, yaw: data.yaw, pitch: 0, plan: [], act: null,
      u: 0, t: 0, greet: 0, other: null, cool: rnd(4, 8), stamp: 0, pending: null, emoT: 0,
      sleepK: 0, stT: 0, stTxt: '',
    }
    world.current.pos[data.id] = S.current.pos
    world.current.cageOf[data.id] = S.current.cage
  }

  // Daftarkan/lepaskan posisi di dunia (aman untuk StrictMode & reset progres)
  useEffect(() => {
    world.current.pos[data.id] = S.current.pos
    world.current.cageOf[data.id] = S.current.cage
    return () => {
      delete world.current.pos[data.id]
      delete world.current.cageOf[data.id]
      freeWheel(world.current, data.id)
      // Hamster dijual/dihapus saat mengejar kuaci: lepaskan klaim agar kuaci bisa dimakan hamster lain
      const act = S.current && S.current.act
      if (act && act.t === 'eat') world.current.claimed.delete(act.id)
      if (act && act.t === 'goto' && act.seed) world.current.claimed.delete(act.seed)
    }
  }, [data.id, world])

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = S.current, W = world.current, a = anim.current, pos = s.pos
    const me = W.ham[data.id] || data // keadaan terbaru (lapar, sakit, umur, sifat) dari state React
    const say = (txt, dur = 2) => { if (emo.current) emo.current.textContent = txt; s.emoT = dur }
    const turn = (target, rate = 8) => { s.yaw += angDiff(target, s.yaw) * Math.min(1, dt * rate) }
    // Koin + notifikasi "+N 🪙" melayang di atas kepala; `fun` = tambahan kebahagiaan hamster
    const reward = (n, fun = 0) => {
      onEarn(n)
      if (fun) onFun(data.id, fun)
      const el = pop.current
      if (!el) return
      el.textContent = `+${n} 🪙`
      if (el.animate) {
        if (s.popAnim) s.popAnim.cancel()
        s.popAnim = el.animate([
          { opacity: 1, transform: 'translateY(0px) scale(1)' },
          { opacity: 1, transform: 'translateY(-8px) scale(1.15)', offset: 0.2 },
          { opacity: 0, transform: 'translateY(-30px) scale(1)' },
        ], { duration: 1400, easing: 'ease-out' })
      }
    }
    const release = () => {
      freeWheel(W, data.id)
      if (s.act && s.act.t === 'eat') W.claimed.delete(s.act.id)
      if (s.act && s.act.t === 'goto' && s.act.seed) W.claimed.delete(s.act.seed)
    }

    // --- perintah dari HUD ---
    const cmd = W.cmd
    if (cmd.stamp !== s.stamp) {
      s.stamp = cmd.stamp
      if (cmd.target === data.id || (cmd.target === 'all' && (cmd.cage == null || s.cage === cmd.cage))) {
        if (s.act && s.act.t === 'curve') s.pending = cmd.type
        else {
          release()
          s.plan = buildPlan(cmd.type, W, data.id)
          s.act = null; s.greet = 0
        }
      }
    }

    // --- emotikon & cooldown ---
    s.cool -= dt
    s.emoT -= dt
    if (s.emoT <= 0 && emo.current && emo.current.textContent) emo.current.textContent = ''

    let sp = 0, sl = false, eat = false
    let pitchTarget = 0
    const busy = s.act && (s.act.t === 'curve' || s.act.t === 'wheel')

    // --- saling menyapa ---
    if (s.greet > 0) {
      s.greet -= dt
      const o = W.pos[s.other]
      if (o) turn(Math.atan2(o.x - pos.x, o.z - pos.z), 6)
    } else {
      if (!busy && s.cool <= 0) {
        for (const id in W.pos) {
          if (id !== data.id && W.cageOf[id] === s.cage && W.pos[id].y < 0.5 && W.pos[id].distanceTo(pos) < 1.5) {
            s.other = id; s.greet = 2; s.cool = rnd(9, 14)
            say(Math.random() < 0.5 ? '💕' : '💬', 2)
            anim.current.hop = 1
            chirp(data.voice)
            break
          }
        }
      }

      // --- ambil aksi berikutnya ---
      if (!s.act) {
        if (s.pending) { s.plan = buildPlan(s.pending, W, data.id); s.pending = null }
        if (!s.plan.length) {
          const any = W.seeds.some((x) => !W.claimed.has(x.id) && cageAt(x.x, x.z) === s.cage) // hanya kuaci di kandangnya sendiri
          const r = Math.random()
          if (!any && W.night > 0.6 && Math.random() < (me.trait === 'sleepy' ? 0.9 : 0.6)) {
            // Malam hari: tidur meringkuk (kuaci tetap diprioritaskan, perintah HUD membangunkan)
            s.plan = [{ t: 'wait', d: rnd(8, 16), sleep: true }]
          } else if (!any && me.trait === 'sleepy' && Math.random() < 0.12) {
            s.plan = [{ t: 'wait', d: rnd(6, 10), sleep: true }] // Pemalas sesekali tidur siang
          } else {
            const type = any ? 'seeds'
              : neighborsOf(s.cage, W.cageCount, W.bridges).length > 0 // ada terowongan yang dibeli: sesekali pindah kandang
                ? (r < 0.38 ? 'wander' : r < 0.52 ? 'slide' : r < 0.66 ? 'wheel' : r < 0.8 ? 'tunnel' : r < 0.94 ? 'switchCage' : 'wander')
                : r < 0.5 ? 'wander' : r < 0.65 ? 'slide' : r < 0.8 ? 'wheel' : r < 0.95 ? 'tunnel' : 'wander'
            s.plan = buildPlan(type, W, data.id)
          }
        }
        s.act = s.plan.shift()
        s.u = 0; s.t = 0
        if (s.act.t === 'wheel') { W.wheels[s.cage].occ = data.id; say('🎡', 1.5); chirp(data.voice) }
        if (s.act.t === 'curve' && s.act.slide) { say('🎢', 1.5); chirp(data.voice) }
      }

      // --- jalankan aksi ---
      const act = s.act
      if (act.t === 'goto') {
        const dx = act.x - pos.x, dz = act.z - pos.z, d = Math.hypot(dx, dz)
        if (d < 0.1) s.act = null
        else {
          const spd = act.spd * speedMul(me) // sifat, sakit, lemah, dan senior memengaruhi kecepatan jalan
          const step = Math.min(d, spd * dt)
          pos.x += (dx / d) * step; pos.z += (dz / d) * step
          turn(Math.atan2(dx, dz), 9)
          sp = Math.min(spd * 9, 22)
        }
        pos.y = THREE.MathUtils.damp(pos.y, 0, 6, dt)
      } else if (act.t === 'curve') {
        const len = act.len || (act.len = act.c.getLength())
        const spd = act.slide ? act.spd * (1 + 2.2 * s.u) : act.spd
        s.u = Math.min(1, s.u + (spd * dt) / len)
        const p = act.c.getPointAt(s.u)
        const tg = act.c.getTangentAt(s.u)
        pos.copy(p)
        turn(Math.atan2(tg.x, tg.z), 14)
        pitchTarget = -Math.asin(THREE.MathUtils.clamp(tg.y, -1, 1)) // arah tangen kurva
        sl = !!act.slide
        sp = act.slide ? 0 : Math.min(spd * 9, 22)
        if (s.u >= 1) {
          if (act.reward === 'slide') { reward(RIDES.slide.base * data.rate * W.levels.slide, 10); onWear(data.id) }
          if (act.reward === 'tunnel') { reward(RIDES.tunnel.base * data.rate * W.levels.tunnel, 5); onWear(data.id) }
          if (act.cage != null) { // selesai melintasi terowongan penghubung: kini berada di kandang baru
            s.cage = act.cage
            W.cageOf[data.id] = act.cage
            onCage(data.id, act.cage)
            say('🚇', 1.5)
          }
          s.act = null
        }
      } else if (act.t === 'wheel') {
        s.t += dt
        const wc = cageCenter(s.cage)
        pos.x = THREE.MathUtils.damp(pos.x, wc.x + 4.5, 6, dt)
        pos.z = THREE.MathUtils.damp(pos.z, wc.z - 2, 6, dt)
        pos.y = THREE.MathUtils.damp(pos.y, 0.12, 6, dt)
        turn(0, 8)
        sp = 17
        if (Math.random() < dt * 0.3) chirp(data.voice)
        act.acc = (act.acc || 0) + dt
        if (act.acc >= 2) { act.acc -= 2; reward(RIDES.wheel.base * data.rate * W.levels.wheel, 3) }
        if (s.t > act.d) { W.wheels[s.cage].occ = null; s.act = null; onWear(data.id) }
      } else if (act.t === 'wait') {
        s.t += dt
        if (!act.sleep) s.yaw += Math.sin(state.clock.elapsedTime * 0.7 + data.yaw) * dt * 0.3
        pos.y = THREE.MathUtils.damp(pos.y, 0, 6, dt)
        if (s.t >= act.d) s.act = null
      } else if (act.t === 'eat') {
        s.t += dt
        eat = true
        if (s.t > 0.9) {
          onEat(act.id, data.id) // App: hapus kuaci, naikkan hunger & happiness hamster ini
          reward(SEED_COIN * data.rate)
          W.claimed.delete(act.id)
          say('😋', 1.5)
          chirp(data.voice)
          s.act = null
        }
      }
    }

    s.pitch = THREE.MathUtils.damp(s.pitch, pitchTarget, 10, dt)
    a.speed = sp; a.slide = sl; a.eat = eat
    g.current.position.copy(pos)
    g.current.rotation.set(s.pitch, s.yaw, 0, 'YXZ')

    // Tidur: badan meringkuk (pipih & melebar) di grup luar, tanpa menyentuh <HamsterModel>
    const sleeping = !!(s.act && s.act.sleep && s.greet <= 0)
    s.sleepK = THREE.MathUtils.damp(s.sleepK, sleeping ? 1 : 0, 5, dt)
    g.current.scale.set(1 + 0.05 * s.sleepK, 1 - 0.2 * s.sleepK, 1 + 0.05 * s.sleepK)

    // Ikon status di atas kepala (diperbarui ~3x per detik, DOM hanya ditulis saat berubah)
    s.stT -= dt
    if (s.stT <= 0) {
      s.stT = 0.3
      const txt = statusIcons(me, { sleeping, now: W.gameNow() })
      if (badge.current && s.stTxt !== txt) { badge.current.textContent = txt; s.stTxt = txt }
    }
  })

  return (
    <group
      ref={g}
      onClick={(e) => {
        e.stopPropagation()
        initAudio()
        chirp(data.voice)
        anim.current.hop = 1
        onSelect(data.id)
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
      }}
    >
      <HamsterModel anim={anim} species={data} />
      {/* Anchor <Html> = tepi bawah label (translate -50%,-100%): label tumbuh ke atas, tidak turun menutupi kepala */}
      <Html position={[0, 1.55 + (speciesVisual(data).baseScale * (AGE_SCALE[data.stage] ?? 1) - 1) * 1.1, 0]} distanceFactor={6.5} zIndexRange={[20, 0]}
        style={{ pointerEvents: 'none', transform: 'translate(-50%, -100%)' }}>
        <div className="flex flex-col items-center select-none">
          {/* elemen tetap ter-mount (ref dipakai useFrame); disembunyikan lewat kelas hidden */}
          <div className={`flex flex-col items-center ${showFull ? '' : 'hidden'}`}>
            <div ref={pop} className="h-4 text-[11px] font-extrabold text-amber-600 opacity-0 whitespace-nowrap"
              style={{ textShadow: '0 1px 3px #fff, 0 0 6px #fff' }} />
            <div ref={emo} className="h-6 text-lg leading-6" />
            <div ref={badge} className="h-5 text-sm leading-5 whitespace-nowrap" style={{ textShadow: '0 1px 3px #fff' }} />
            <div className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shadow whitespace-nowrap transition ${
              selected ? 'bg-amber-400 text-amber-950 ring-2 ring-white' : 'bg-white/85 text-amber-900'}`}>
              {STAGE_INFO[data.stage] ? STAGE_INFO[data.stage].ic : ''} {data.name}
            </div>
          </div>
          {showMini && (
            <span className="block w-2.5 h-2.5 rounded-full ring-2 ring-white shadow" style={{ background: speciesVisual(data).tint }} />
          )}
        </div>
      </Html>
    </group>
  )
}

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
const HOUR_OVERRIDE = (() => {
  try {
    const v = parseFloat(new URLSearchParams(window.location.search).get('hour'))
    return Number.isFinite(v) ? ((v % 24) + 24) % 24 : null
  } catch (e) { return null }
})()
const clockHour = () => {
  if (HOUR_OVERRIDE !== null) return HOUR_OVERRIDE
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
const focusGoal = (k) => (k === 'all'
  ? { target: V(0, 1.5, 0), dist: 36 }
  : { target: V(CAGE_POS[k][0], 1.5, CAGE_POS[k][1]), dist: 17.5 })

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
function Scene({ world, seeds, hamsters, unlockedBridges, onEat, onEarn, onFun, onWear, selected, onSelect, labelMode, cageCount, onCage, focus, camTarget, epoch }) {
  const bgRef = useRef(), ambRef = useRef(), sunRef = useRef()
  const tex = useBeddingTexture()
  return (
    <>
      <color ref={bgRef} attach="background" args={['#f3e3cc']} />
      <DayNight bgRef={bgRef} ambRef={ambRef} sunRef={sunRef} />
      <ambientLight ref={ambRef} intensity={0.55} color="#ffe9cc" />
      <directionalLight
        ref={sunRef} position={[7, 11, 6]} intensity={2.2} color="#ffe2b8" castShadow
        shadow-mapSize={[4096, 4096]} shadow-bias={-0.0004}
        shadow-camera-left={-20} shadow-camera-right={20}
        shadow-camera-top={20} shadow-camera-bottom={-20}
        shadow-camera-near={1} shadow-camera-far={50}
      />
      {/* Environment tanpa unduhan HDR agar jalan offline */}
      <Environment resolution={256} environmentIntensity={0.9}>
        <Lightformer form="rect" intensity={2.5} color="#fff1dd" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#ffd9b0" position={[-9, 3, 4]} rotation-y={Math.PI / 2} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#cfe4ff" position={[9, 3, -4]} rotation-y={-Math.PI / 2} scale={[10, 6, 1]} />
      </Environment>

      <CameraRig focus={focus} />
      <Table />
      {CAGE_POS.map(([cx, cz], k) => (k < cageCount ? (
        <group key={k} position={[cx, 0, cz]}>
          <Cage tex={tex} />
          <SlideSet />
          <Wheel world={world} idx={k} />
          <Tunnel />
        </group>
      ) : <LockedPlot key={k} pos={[cx, 0, cz]} />))}
      {bridgesOpen(cageCount, unlockedBridges).map((b) => <BridgeTunnel key={`${b.a}-${b.b}`} bridge={b} />)}
      {seeds.map((s) => <Seed key={s.id} seed={s} />)}
      {hamsters.map((h) => (
        <Hamster key={`${epoch}-${h.id}`} data={h} world={world} onEat={onEat} onEarn={onEarn} onFun={onFun} onWear={onWear}
          selected={selected === h.id} onSelect={onSelect} labelMode={labelMode} onCage={onCage} />
      ))}

      <ContactShadows position={[0, 0.02, 0]} opacity={0.45} scale={[32, 24]} blur={2.2} far={2.5} resolution={2048} />
      <OrbitControls
        makeDefault enableDamping enablePan screenSpacePanning={false}
        target={camTarget} minDistance={7} maxDistance={42}
        minPolarAngle={0.15} maxPolarAngle={Math.PI / 2.1}
      />
    </>
  )
}

/* ================================ HUD =============================== */
const Btn = ({ onClick, children }) => (
  <button
    onClick={onClick}
    className="px-4 py-2 rounded-2xl bg-white/85 hover:bg-white text-amber-900 font-semibold shadow-lg backdrop-blur active:scale-95 transition"
  >
    {children}
  </button>
)

const ActBtn = ({ onClick, disabled, tone = 'amber', children }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`px-2 py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
      disabled ? 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'
        : tone === 'rose' ? 'bg-rose-500 text-white hover:bg-rose-600'
        : tone === 'green' ? 'bg-emerald-500 text-white hover:bg-emerald-600'
        : 'bg-amber-500 text-white hover:bg-amber-600'}`}
  >
    {children}
  </button>
)

const barColor = (v) => (v < 30 ? '#ef4444' : v < 60 ? '#f59e0b' : '#22c55e')
const Bar = ({ icon, label, value }) => (
  <div className="flex items-center gap-2 text-xs">
    <span className="w-[4.5rem] shrink-0">{icon} {label}</span>
    <div className="flex-1 h-2.5 rounded-full bg-amber-200/70 overflow-hidden">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.round(value)}%`, background: barColor(value) }} />
    </div>
    <span className="w-7 text-right tabular-nums font-semibold">{Math.round(value)}</span>
  </div>
)

const phaseOf = (h) => (h >= 5 && h < 11 ? ['🌅', 'Pagi'] : h >= 11 && h < 16 ? ['☀️', 'Siang'] : h >= 16 && h < 19 ? ['🌇', 'Sore'] : ['🌙', 'Malam'])
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

/* --------------------- Kartu profil hamster terpilih ------------------ */
function ProfileCard({ h, now, coins, onClose, onBrush, onMed, onBreed, onSell, compact = false }) {
  const sp = SPECIES_BY_CODE[h.code]
  const rar = RARITY[sp.tier]
  const tr = TRAIT_INFO[h.trait]
  const prog = stageProgress(h, now)
  const ready = isBreedReady(h, now)
  const cd = Math.max(0, (h.cdUntil || 0) - now)
  const crit = h.health < 30 && h.hunger < 30 && h.hygiene < 30
  const flags = []
  if (h.isSick) flags.push(['🤢', 'Sakit (umur dijeda)'])
  if (h.hygiene < 45) flags.push(['💩', 'Kotor'])
  if (h.hunger < 30) flags.push(['🍽️', 'Lapar'])
  if (h.happiness < 25 && !h.isSick) flags.push(['😢', 'Murung'])
  if (ready) flags.push(['❤️', 'Siap breeding'])
  return (
    <div className={`absolute overflow-y-auto rounded-3xl bg-amber-50/95 text-amber-950 shadow-2xl backdrop-blur p-4 space-y-3 ${compact ? 'left-2 bottom-24 w-[min(21rem,calc(100vw-1rem))] max-h-[calc(100dvh-10.5rem)]' : 'left-3 bottom-3 w-[21rem] max-w-[calc(100vw-1.5rem)] max-h-[72vh]'}`}>
      <div className="flex items-start gap-3">
        <span className="w-11 h-11 rounded-full shrink-0 shadow-inner"
          style={{ background: sp.tint, boxShadow: sp.glow > 0 ? `0 0 ${6 + sp.glow * 28}px ${sp.emissive}` : undefined }} />
        <div className="flex-1 min-w-0">
          <div className="font-bold text-lg leading-tight truncate">{h.name}</div>
          <div className="text-xs opacity-80 truncate">{sp.name} · {BREED_LABEL[sp.breed]}</div>
          <div className="mt-1 flex flex-wrap gap-1.5 items-center">
            <span className="text-[11px] font-bold text-white px-2 py-0.5 rounded-full" style={{ background: rar.color }}>{rar.name}</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-200" title={tr.d}>{tr.ic} {tr.n}</span>
            <span className="text-[11px] opacity-70">Gen {h.generation} · ×{h.rate} · Kandang {(h.cageIndex ?? 0) + 1}</span>
          </div>
        </div>
        <button onClick={onClose} className="px-2 py-0.5 rounded-lg hover:bg-amber-200 font-bold" aria-label="Tutup kartu">✕</button>
      </div>

      <div className="text-xs space-y-1">
        <div className="flex justify-between">
          <span className="font-semibold">{STAGE_INFO[prog.stage].ic} {STAGE_INFO[prog.stage].n} · umur {fmtDur(prog.age)}</span>
          <span className="opacity-70">{prog.next ? `menuju ${STAGE_INFO[prog.next].n} ${fmtDur(prog.remain)}` : 'tahap akhir'}</span>
        </div>
        <div className="h-1.5 rounded-full bg-amber-200/70 overflow-hidden">
          <div className="h-full bg-emerald-400 transition-all duration-500" style={{ width: `${prog.pct}%` }} />
        </div>
        <div className="opacity-70">{tr.d}</div>
      </div>

      <div className="space-y-1.5">
        <Bar icon="🍽️" label="Kenyang" value={h.hunger} />
        <Bar icon="😊" label="Senang" value={h.happiness} />
        <Bar icon="🧼" label="Bersih" value={h.hygiene} />
        <Bar icon="❤️" label="Sehat" value={h.health} />
      </div>

      {(flags.length > 0 || crit) && (
        <div className="flex flex-wrap gap-1.5">
          {flags.map(([ic, t]) => (
            <span key={t} className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white shadow-sm">{ic} {t}</span>
          ))}
          {crit && <span className="text-[11px] font-black text-red-600 animate-pulse">⚠️ Kritis! Beri makan, sikat, dan obati</span>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <ActBtn onClick={onBrush} disabled={coins < BRUSH_COST}>🧼 Bersihkan/Sikat · {BRUSH_COST} 🪙</ActBtn>
        <ActBtn onClick={onMed} disabled={!h.isSick || coins < MED_COST} tone="green">💊 {h.isSick ? `Beri Obat · ${MED_COST} 🪙` : 'Sehat'}</ActBtn>
        <ActBtn onClick={onBreed} tone="rose">💕 Breeding{ready ? ' ❤️' : ''}</ActBtn>
        <ActBtn onClick={onSell}>💰 Jual +{sellValue(h, now)} 🪙</ActBtn>
      </div>

      <div className="text-[11px] opacity-70 leading-snug">
        Jatah kawin {h.breedsLeft}/{BREEDS_MAX}{cd > 0 ? ` · istirahat ${fmtDur(cd)}` : ''}
        {h.parentNames.length ? ` · anak dari ${h.parentNames.join(' & ')}` : ' · generasi pionir'}
        <br />Tombol perintah di atas kini memerintah hamster ini. Klik area kosong untuk melepas.
      </div>
    </div>
  )
}

/* ---------------------------- Modal breeding -------------------------- */
function BreedModal({ aId, views, coins, now, maxHam, onClose, onBreed }) {
  const [bId, setBId] = useState('')
  const A = views.find((h) => h.id === aId)
  if (!A) return null
  const B = views.find((h) => h.id === bId)
  const others = views.filter((h) => h.id !== aId)
  const block = B ? breedBlock(A, B, { now, coins, count: views.length, max: maxHam }) : 'Pilih pasangan dulu'
  const sp = (h) => SPECIES_BY_CODE[h.code]
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-black/35 p-3" onClick={onClose}>
      <div className="w-[26rem] max-w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="font-bold text-lg">💕 Breeding</div>
          <button onClick={onClose} className="px-2 py-0.5 rounded-lg hover:bg-amber-200 font-bold" aria-label="Tutup">✕</button>
        </div>
        <div className="rounded-2xl bg-white/80 p-3 text-sm">
          <div className="text-xs opacity-60">Induk A</div>
          <div className="font-semibold">{TRAIT_INFO[A.trait].ic} {A.name} · {sp(A).name}</div>
          <div className="text-xs opacity-70">{STAGE_INFO[A.stage].n} · jatah {A.breedsLeft}/{BREEDS_MAX}</div>
        </div>
        <div>
          <div className="text-xs opacity-60 mb-1">Induk B</div>
          <select value={bId} onChange={(e) => setBId(e.target.value)} className="w-full rounded-xl border border-amber-300 bg-white p-2 text-sm">
            <option value="">Pilih pasangan…</option>
            {others.map((h) => (
              <option key={h.id} value={h.id}>
                {TRAIT_INFO[h.trait].ic} {h.name} · {sp(h).name} · {STAGE_INFO[h.stage].n} · {h.breedsLeft}/{BREEDS_MAX}
              </option>
            ))}
          </select>
        </div>
        {B && (
          <div className="text-sm space-y-1">
            <div>Biaya kawin: <b>{breedFee(A, B).toLocaleString('id-ID')} 🪙</b> (tier tertinggi induk)</div>
            {isInbred(A, B) && <div className="text-amber-700">⚠️ Inbreeding: peluang naik tier turun, Legendary hanya 1%.</div>}
            <div className={block ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>
              {block || '✅ Siap kawin!'}
            </div>
          </div>
        )}
        <p className="text-[11px] opacity-70 leading-snug">
          Tier anak mengikuti tier induk. Legendary hanya bisa lahir jika salah satu induk Epic/Legendary (peluang 4%).
          Induk yang kenyang & bersih punya peluang lebih baik; kepribadian Rakus dan Galak memberi bonus.
          Anak lahir sebagai Bayi dan butuh waktu untuk dewasa.
        </p>
        <button
          onClick={() => onBreed(A.id, B.id)}
          disabled={!B || !!block}
          className={`w-full py-2 rounded-xl font-semibold transition active:scale-95 ${
            !B || block ? 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed' : 'bg-rose-500 text-white hover:bg-rose-600'}`}
        >
          💕 Kawinkan
        </button>
      </div>
    </div>
  )
}

/* ---------------------------- Modal sikat/mandi ----------------------- */
const BRUSH_PX_PER_PCT = 16 // ~1600 px usapan = 100%
const DIRT_SPOTS = [[62, 84, 7], [138, 80, 6], [92, 70, 5], [112, 118, 8], [70, 126, 6], [132, 128, 5], [100, 142, 6]]

// Avatar hamster 2D (SVG) berwarna sp.tint dengan pendar sp.emissive/sp.glow; noda kotor memudar mengikuti progres
function HamsterAvatar({ sp, happy, clean }) {
  const line = { stroke: '#5b3a1e', strokeOpacity: 0.45, strokeWidth: 3 }
  const dirt = Math.max(0, 1 - clean / 85)
  return (
    <svg viewBox="0 0 200 180" className="w-full h-full overflow-visible"
      style={sp.glow > 0 ? { filter: `drop-shadow(0 0 ${8 + sp.glow * 36}px ${sp.emissive})` } : undefined} aria-hidden="true">
      <ellipse cx="100" cy="168" rx="62" ry="8" fill="#000" opacity="0.12" />
      <circle cx="52" cy="52" r="21" fill={sp.tint} {...line} />
      <circle cx="148" cy="52" r="21" fill={sp.tint} {...line} />
      <circle cx="52" cy="53" r="11" fill="#f9a8c0" />
      <circle cx="148" cy="53" r="11" fill="#f9a8c0" />
      <ellipse cx="70" cy="158" rx="16" ry="9" fill={sp.tint} {...line} />
      <ellipse cx="130" cy="158" rx="16" ry="9" fill={sp.tint} {...line} />
      <ellipse cx="100" cy="102" rx="74" ry="62" fill={sp.tint} {...line} />
      <ellipse cx="100" cy="126" rx="44" ry="32" fill="#fff" opacity="0.5" />
      <circle cx="54" cy="112" r="13" fill="#ff9fb8" opacity="0.6" />
      <circle cx="146" cy="112" r="13" fill="#ff9fb8" opacity="0.6" />
      {happy ? (
        <g fill="none" stroke="#3b2314" strokeWidth="4.5" strokeLinecap="round">
          <path d="M66 94 Q76 82 86 94" />
          <path d="M114 94 Q124 82 134 94" />
        </g>
      ) : (
        <g>
          <circle cx="76" cy="92" r="8" fill="#3b2314" /><circle cx="124" cy="92" r="8" fill="#3b2314" />
          <circle cx="79" cy="89" r="3" fill="#fff" /><circle cx="127" cy="89" r="3" fill="#fff" />
        </g>
      )}
      <ellipse cx="100" cy="106" rx="6" ry="4" fill="#e07a96" />
      {happy ? (
        <path d="M88 112 Q100 130 112 112 Z" fill="#e0607f" stroke="#5b3a1e" strokeOpacity="0.5" strokeWidth="2" strokeLinejoin="round" />
      ) : (
        <path d="M100 111 Q93 121 85 115 M100 111 Q107 121 115 115" fill="none" stroke="#5b3a1e" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />
      )}
      <g stroke="#5b3a1e" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round">
        <path d="M44 104 L22 98 M44 112 L20 114" /><path d="M156 104 L178 98 M156 112 L180 114" />
      </g>
      <ellipse cx="82" cy="146" rx="11" ry="8" fill={sp.tint} {...line} />
      <ellipse cx="118" cy="146" rx="11" ry="8" fill={sp.tint} {...line} />
      {dirt > 0.02 && DIRT_SPOTS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#8b5e3c" opacity={Math.min(0.7, dirt * 0.7)} />
      ))}
    </svg>
  )
}

const StarSvg = ({ size }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z" fill="#fde047" stroke="#f59e0b" strokeWidth="1" strokeLinejoin="round" />
  </svg>
)

// Spons/sikat kustom yang mengikuti kursor di area mandi
const SpongeSvg = () => (
  <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
    <rect x="8" y="16" width="48" height="34" rx="12" fill="#fcd34d" stroke="#d97706" strokeWidth="3" />
    <rect x="8" y="38" width="48" height="12" rx="6" fill="#34d399" opacity="0.85" />
    <circle cx="22" cy="27" r="3" fill="#d97706" opacity="0.45" /><circle cx="36" cy="24" r="2.5" fill="#d97706" opacity="0.45" />
    <circle cx="44" cy="31" r="3" fill="#d97706" opacity="0.45" /><circle cx="30" cy="33" r="2" fill="#d97706" opacity="0.45" />
    <circle cx="52" cy="12" r="5" fill="#fff" stroke="#7dd3fc" strokeWidth="2" /><circle cx="14" cy="10" r="3.5" fill="#fff" stroke="#7dd3fc" strokeWidth="2" />
  </svg>
)

function BrushModal({ h, onClose, onDone }) {
  const sp = SPECIES_BY_CODE[h.code]
  const areaRef = useRef(null), hamRef = useRef(null), spongeRef = useRef(null)
  const pctRef = useRef(0), lastRef = useRef(null), puffAcc = useRef(0), chirpAcc = useRef(0)
  const doneRef = useRef(false), pid = useRef(0), wiggleT = useRef(null), timers = useRef([])
  const [pct, setPct] = useState(0)
  const [wiggle, setWiggle] = useState(false)
  const [parts, setParts] = useState([])

  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      clearTimeout(wiggleT.current)
      timers.current.forEach(clearTimeout)
    }
  }, [onClose])

  const place = (e, down) => {
    const a = areaRef.current, s = spongeRef.current
    if (!a || !s) return
    const r = a.getBoundingClientRect()
    s.style.opacity = '1'
    s.style.transform = `translate(${e.clientX - r.left - 32}px, ${e.clientY - r.top - 40}px) rotate(${down ? -32 : -12}deg) scale(${down ? 0.92 : 1})`
  }

  const overHamster = (x, y) => {
    const el = hamRef.current
    if (!el) return false
    const r = el.getBoundingClientRect()
    const dx = (x - (r.left + r.width / 2)) / (r.width / 2), dy = (y - (r.top + r.height / 2)) / (r.height / 2)
    return dx * dx + dy * dy <= 1.15
  }

  const spawn = (e) => {
    const a = areaRef.current
    if (!a) return
    const r = a.getBoundingClientRect()
    const fresh = Array.from({ length: 3 }, () => {
      const id = ++pid.current
      const star = Math.random() < 0.3
      const p = {
        id, star, size: star ? 14 + Math.random() * 10 : 10 + Math.random() * 16,
        x: e.clientX - r.left + (Math.random() - 0.5) * 70, y: e.clientY - r.top + (Math.random() - 0.5) * 50,
        dx: (Math.random() - 0.5) * 50, dy: -(26 + Math.random() * 44),
      }
      timers.current.push(setTimeout(() => setParts((ps) => ps.filter((q) => q.id !== id)), 900))
      return p
    })
    setParts((ps) => [...ps, ...fresh].slice(-24))
  }

  const down = (e) => {
    initAudio()
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch (err) { /* abaikan */ }
    lastRef.current = { x: e.clientX, y: e.clientY }
    place(e, true)
  }
  const move = (e) => {
    place(e, e.buttons > 0)
    const last = lastRef.current
    lastRef.current = { x: e.clientX, y: e.clientY }
    if (doneRef.current || !last || !(e.buttons > 0)) return
    if (!overHamster(e.clientX, e.clientY)) return
    const d = Math.min(Math.hypot(e.clientX - last.x, e.clientY - last.y), 60)
    if (d < 0.5) return
    pctRef.current = Math.min(100, pctRef.current + d / BRUSH_PX_PER_PCT)
    setPct(pctRef.current)
    setWiggle(true)
    clearTimeout(wiggleT.current)
    wiggleT.current = setTimeout(() => setWiggle(false), 220)
    puffAcc.current += d
    if (puffAcc.current > 26) { puffAcc.current = 0; spawn(e) }
    chirpAcc.current += d
    if (chirpAcc.current > 260) { chirpAcc.current = 0; chirp(h.voice) }
    if (pctRef.current >= 100) { doneRef.current = true; onDone(h.id) }
  }
  const up = (e) => { lastRef.current = null; place(e, false) }
  const leave = () => { if (spongeRef.current) spongeRef.current.style.opacity = '0'; lastRef.current = null }

  const shown = Math.floor(pct)
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-black/35 p-3">
      <style>{`
        @keyframes bm-wiggle { 0%,100%{transform:rotate(-5deg) translateY(0) scale(1)} 25%{transform:rotate(5deg) translateY(-9px) scale(1.04,.97)} 50%{transform:rotate(-4deg) translateY(0) scale(.98,1.03)} 75%{transform:rotate(4deg) translateY(-6px) scale(1.03)} }
        @keyframes bm-float { 0%{opacity:0;transform:translate(-50%,-50%) scale(.4)} 20%{opacity:1} 100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(1.1)} }
      `}</style>
      <div className="w-[26rem] max-w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-full shrink-0 shadow-inner"
            style={{ background: sp.tint, boxShadow: sp.glow > 0 ? `0 0 ${6 + sp.glow * 28}px ${sp.emissive}` : undefined }} />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-lg leading-tight truncate">{h.name}</div>
            <div className="text-xs opacity-80 truncate">{sp.name} · {BREED_LABEL[sp.breed]}</div>
          </div>
          <button onClick={onClose} className="px-2 py-0.5 rounded-lg hover:bg-amber-200 font-bold" aria-label="Batal, tutup tanpa memotong koin">✕</button>
        </div>

        <div className="text-sm">
          <div className="font-semibold">Usap-usap hamster untuk membersihkan!</div>
          <div className="text-[11px] opacity-70">Tahan klik/sentuhan lalu gosok bolak-balik. Biaya {BRUSH_COST} koin baru dipotong setelah bersih.</div>
        </div>

        <div
          ref={areaRef}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={leave}
          className="relative h-[min(18rem,42dvh)] rounded-3xl overflow-hidden select-none cursor-none bg-gradient-to-b from-sky-100 via-amber-50 to-amber-200 shadow-inner ring-2 ring-white"
          style={{ touchAction: 'none' }}
        >
          {/* hiasan busa & pasir */}
          <span className="absolute left-4 top-5 w-10 h-10 rounded-full bg-white/70" />
          <span className="absolute left-12 top-3 w-6 h-6 rounded-full bg-white/60" />
          <span className="absolute right-5 top-8 w-12 h-12 rounded-full bg-white/70" />
          <span className="absolute right-16 top-4 w-5 h-5 rounded-full bg-white/60" />
          <span className="absolute left-6 bottom-16 w-8 h-8 rounded-full bg-white/60" />
          <span className="absolute right-7 bottom-20 w-7 h-7 rounded-full bg-white/60" />
          <div className="absolute inset-x-0 bottom-0 h-20 bg-amber-200/70 rounded-t-[3rem]" />

          <div className="absolute inset-x-0 top-3 bottom-14 grid place-items-center pointer-events-none">
            <div ref={hamRef} className="w-48 h-44"
              style={wiggle ? { animation: 'bm-wiggle .3s ease-in-out infinite' } : undefined}>
              <HamsterAvatar sp={sp} happy={wiggle || pct >= 100} clean={pct} />
            </div>
          </div>

          {parts.map((p) => (
            <span key={p.id} className="absolute pointer-events-none"
              style={{ left: p.x, top: p.y, '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, animation: 'bm-float .9s ease-out forwards' }}>
              {p.star ? <StarSvg size={p.size} />
                : <span className="block rounded-full bg-white/90 border border-sky-200 shadow-sm" style={{ width: p.size, height: p.size }} />}
            </span>
          ))}

          <div className="absolute inset-x-4 bottom-3 rounded-full bg-white/90 shadow px-2 py-1.5 pointer-events-none">
            <div className="h-2.5 rounded-full bg-amber-200 overflow-hidden">
              <div className="h-full rounded-full bg-sky-400 transition-[width] duration-100" style={{ width: `${shown}%` }} />
            </div>
            <div className="text-[11px] font-bold text-center text-sky-800 leading-tight mt-0.5">Kebersihan {shown}%</div>
          </div>

          <div ref={spongeRef} className="absolute left-0 top-0 pointer-events-none opacity-0" style={{ willChange: 'transform' }}>
            <SpongeSvg />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------- Ensiklopedia & Toko 50 spesies ------------------- */
function SpeciesBook({ coins, count, max, seen, owned, onAdopt, onClose }) {
  const [tier, setTier] = useState(-1)
  const list = SPECIES50.filter((s) => tier < 0 || s.tier === tier)
  const full = count >= max
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-black/35 p-3" onClick={onClose}>
      <div className="w-[64rem] max-w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-bold text-xl">📖 Ensiklopedia & Toko 50 Spesies</div>
            <div className="text-sm opacity-80">
              Ditemukan <b>{seen.length}/50</b> · 🪙 <b>{coins.toLocaleString('id-ID')}</b> · Kandang {count}/{max}
              {full && <span className="text-red-600 font-semibold"> (penuh, jual hamster dulu)</span>}
            </div>
            <div className="mt-1.5 h-2 w-64 max-w-full rounded-full bg-amber-200/70 overflow-hidden">
              <div className="h-full bg-amber-500" style={{ width: `${(seen.length / 50) * 100}%` }} />
            </div>
          </div>
          <button onClick={onClose} className="px-2 py-0.5 rounded-lg hover:bg-amber-200 font-bold" aria-label="Tutup">✕</button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[-1, 0, 1, 2, 3, 4].map((t) => (
            <button key={t} onClick={() => setTier(t)}
              className={`px-3 py-1 rounded-full text-sm font-semibold transition ${tier === t ? 'text-white' : 'bg-white/80 hover:bg-white'}`}
              style={tier === t ? { background: t < 0 ? '#b45309' : RARITY[t].color } : undefined}>
              {t < 0 ? 'Semua' : TIERS[t]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {list.map((sp) => {
            const rar = RARITY[sp.tier]
            const price = rar.price
            const found = seen.includes(sp.code)
            const can = !full && coins >= price
            return (
              <div key={sp.code} className="rounded-2xl bg-white/80 p-3 shadow-sm flex flex-col items-center text-center gap-1.5">
                <span className="w-12 h-12 rounded-full shadow-inner"
                  style={{ background: sp.tint, boxShadow: sp.glow > 0 ? `0 0 ${6 + sp.glow * 28}px ${sp.emissive}` : undefined }} />
                <div className="font-semibold text-sm leading-tight min-h-[2.2rem] flex items-center">{sp.name}</div>
                <span className="text-[11px] font-bold text-white px-2 py-0.5 rounded-full" style={{ background: rar.color }}>{rar.name}</span>
                <div className="text-[11px] opacity-75">{BREED_LABEL[sp.breed]} · ×{rar.rate}{sp.glow > 0 ? ' · ✨' : ''}</div>
                <div className="text-[11px] h-4">
                  {owned[sp.code] ? <span className="text-emerald-700 font-semibold">Dimiliki ×{owned[sp.code]}</span>
                    : found ? <span className="opacity-60">✓ Pernah dimiliki</span> : <span className="opacity-40">Belum ditemukan</span>}
                </div>
                <button onClick={() => onAdopt(sp)} disabled={!can}
                  className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                    can ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
                  Adopsi · {price.toLocaleString('id-ID')} 🪙
                </button>
              </div>
            )
          })}
        </div>
        <p className="text-[11px] opacity-70">
          Spesies baru juga bisa didapat lewat 💕 Breeding. Adopsi datang sebagai hamster Dewasa dengan kepribadian acak.
        </p>
      </div>
    </div>
  )
}

/* ======================== TAMPILAN RINGKAS (HP) ======================= */
// Aktif di layar sempit (< 768px, portrait) ATAU pendek (<= 500px tinggi, landscape HP). Murni urusan tata letak HUD.
const COMPACT_Q = '(max-width: 767px), (max-height: 500px)'
function useCompact() {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(COMPACT_Q).matches : false)
  const [c, setC] = useState(get)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const mq = window.matchMedia(COMPACT_Q), f = () => setC(mq.matches)
    f()
    if (mq.addEventListener) mq.addEventListener('change', f); else mq.addListener(f)
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', f); else mq.removeListener(f) }
  }, [])
  return c
}
// Tombol kompak untuk dock bawah di HP
const MBtn = ({ onClick, children, title }) => (
  <button onClick={onClick} title={title}
    className="shrink-0 whitespace-nowrap px-2.5 py-1.5 rounded-xl bg-white/90 text-amber-900 text-[11px] font-semibold shadow active:scale-95 transition">
    {children}
  </button>
)

/* ================================== APP ============================== */
export default function App() {
  const save = useMemo(loadSave, [])
  const compact = useCompact() // true di HP (portrait/landscape): header ringkas + dock bawah
  const world = useRef({
    pos: {}, seeds: [], claimed: new Set(), wheels: [{ occ: null }, { occ: null }, { occ: null }, { occ: null }], cageOf: {}, cageCount: save.cageCount || 1, bridges: save.unlockedBridges, cmd: { stamp: 0, type: '', target: null },
    levels: save.levels, gameNow, night: nightFactor(clockHour()),
    ham: Object.fromEntries(save.hamsters.map((h) => [h.id, { ...h, stage: stageFromBornAt(h.bornAt, gameNow()) }])),
  })
  const [coins, setCoins] = useState(save.coins)
  const [hamsters, setHamsters] = useState(save.hamsters)
  const [seen, setSeen] = useState(save.seen)
  const [levels, setLevels] = useState(save.levels)
  const [cageCount, setCageCount] = useState(save.cageCount || 1) // kandang terbuka (1-4)
  const [unlockedBridges, setUnlockedBridges] = useState(save.unlockedBridges) // ID terowongan penghubung yang sudah dibeli ('0-1', '0-2', '1-3', '2-3')
  const [deaths, setDeaths] = useState(save.deaths) // statistik hamster yang meninggal
  const [focus, setFocus] = useState({ k: (save.cageCount || 1) > 1 ? 'all' : 0, n: 0 }) // target kamera
  const [seedCage, setSeedCage] = useState(0) // kandang target terakhir dipilih (dipakai saat kamera mode "Semua")
  const [epoch, setEpoch] = useState(0) // naik saat reset progres agar semua <Hamster> dibuat ulang
  const maxHam = capacityFor(cageCount)
  // Kandang aktif untuk Sebar Kuaci: kandang yang difokuskan kamera (1-4); mode "Semua" memakai kandang terakhir dipilih
  const activeCage = typeof focus.k === 'number' && focus.k < cageCount ? focus.k : Math.min(seedCage, cageCount - 1)
  const camInit = useMemo(() => {
    const all = (save.cageCount || 1) > 1
    const t = all ? [0, 1.5, 0] : [CAGE_POS[0][0], 1.5, CAGE_POS[0][1]]
    const d = all ? 36 : 17.5
    return { target: t, pos: [t[0] + 0.5714 * d, t[1] + 0.3714 * d, t[2] + 0.7429 * d] }
  }, [save])
  const focusCam = (k) => { if (typeof k === 'number') setSeedCage(k); setFocus((f) => ({ k, n: f.n + 1 })) }
  const [shopOpen, setShopOpen] = useState(false)
  const [bookOpen, setBookOpen] = useState(false)
  const [breedFor, setBreedFor] = useState(null)
  const [seeds, setSeeds] = useState([])
  const [eaten, setEaten] = useState(save.eaten)
  const [selected, setSelected] = useState(null)
  const [sound, setSound] = useState(true)
  const [labelMode, setLabelMode] = useState('all') // 'all' | 'selected' | 'off'
  const [toast, setToast] = useState('')
  const [now, setNow] = useState(gameNow)
  const [hour, setHour] = useState(clockHour)
  const [brushFor, setBrushFor] = useState(null) // id hamster yang sedang dimandikan di BrushModal (null = tertutup)
  const rr = useRef(0), seedId = useRef(0), stamp = useRef(0), toastT = useRef(null), idc = useRef(save.nextId)
  const nextId = () => 'H' + idc.current++

  // Keadaan hamster + tahap umur (dihitung dari bornAt) untuk render 3D & HUD
  const views = useMemo(() => hamsters.map((h) => ({ ...h, stage: stageFromBornAt(h.bornAt, now) })), [hamsters, now])

  useEffect(() => { world.current.seeds = seeds }, [seeds])
  useEffect(() => { world.current.cageCount = cageCount }, [cageCount])
  useEffect(() => { world.current.bridges = unlockedBridges }, [unlockedBridges])
  useEffect(() => { world.current.levels = levels }, [levels])
  // Cermin keadaan hamster ke dunia 3D (dibaca AI tiap frame tanpa memicu render ulang)
  useEffect(() => { world.current.ham = Object.fromEntries(views.map((v) => [v.id, v])) }, [views])
  useEffect(() => { audio.on = sound }, [sound])

  // Simpan progres otomatis (v2)
  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 2, coins, levels, hamsters: hamsters.map(serializeHamster), seen, eaten, nextId: idc.current, cageCount, deaths, unlockedBridges,
      }))
    } catch (e) { /* storage penuh/diblokir */ }
  }, [coins, levels, hamsters, seen, eaten, cageCount, deaths, unlockedBridges])

  // Detak simulasi: lapar, kotor, risiko sakit, penuaan (dijeda saat tab tersembunyi)
  useEffect(() => {
    const iv = setInterval(() => {
      if (document.hidden) return
      setHamsters((hs) => hs.map((h) => tickHamster(h, Math.random, TICK_MS * AGE_SPEED, gameNow())))
      setNow(gameNow())
    }, TICK_MS)
    return () => clearInterval(iv)
  }, [])

  // Jam dunia untuk fase hari (hamster tidur saat malam) dan label HUD
  useEffect(() => {
    const f = () => { const h = clockHour(); world.current.night = nightFactor(h); setHour(h) }
    f()
    const iv = setInterval(f, 5000)
    return () => clearInterval(iv)
  }, [])

  const say = (msg, ms = 2200) => {
    setToast(msg)
    clearTimeout(toastT.current)
    toastT.current = setTimeout(() => setToast(''), ms)
  }

  // ---- Kematian: health <= 0 (terlantar/sakit/kelaparan atau usia tua) ----
  useEffect(() => {
    const dead = hamsters.filter(isDead)
    if (!dead.length) return
    const ids = new Set(dead.map((d) => d.id)), t = gameNow()
    const remaining = hamsters.filter((h) => !ids.has(h.id))
    let msg = dead.map((d) => `🕊️ ${d.name} telah meninggal karena ${deathCause(d, t)}...`).join('  ')
    let next = remaining
    // Jaring pengaman: semua hamster mati dan koin tak cukup adopsi Common termurah -> 1 hamster Common gratis
    if (!remaining.length && coins < RARITY[0].price) {
      const pool = SPECIES50.filter((sp) => sp.tier === 0)
      const pick = pool[Math.floor(Math.random() * pool.length)]
      const gift = {
        ...makeHamster({ id: nextId(), name: pickName(), code: pick.code, bornAt: gameNow() - STAGE_MS.adult - 3600000 }),
        start: spawnSpot(), yaw: rnd(-3, 3), cageIndex: 0,
      }
      next = [gift]
      setSeen((sv) => (sv.includes(gift.code) ? sv : [...sv, gift.code]))
      msg += `  🎁 ${gift.name} (${SPECIES_BY_CODE[gift.code].name}) hamster pemula gratis menemanimu!`
    }
    setDeaths((n) => n + dead.length)
    setHamsters(next)
    if (selected && ids.has(selected)) setSelected(null)
    if (brushFor && ids.has(brushFor)) setBrushFor(null)
    if (breedFor && ids.has(breedFor)) setBreedFor(null)
    say(msg, 5500)
  }, [hamsters]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = (type, label, cage = null) => {
    initAudio()
    const isRide = type === 'slide' || type === 'wheel' || type === 'tunnel'
    const able = (h) => !isRide || (!h.isSick && h.stage !== 'baby')
    let target
    if (type === 'seeds') target = 'all'
    else {
      const sel = views.find((h) => h.id === selected)
      if (sel) {
        if (!able(sel)) return say(`${sel.name} ${sel.isSick ? 'sedang sakit 🤢, beri obat dulu' : 'masih bayi 🍼, belum boleh main wahana'}`)
        target = sel.id
      } else {
        const pool = views.filter(able)
        if (!pool.length) return say('Semua hamster sedang sakit atau masih bayi')
        target = pool[rr.current++ % pool.length].id
      }
    }
    world.current.cmd = { stamp: ++stamp.current, type, target, cage }
    const who = target === 'all' ? (cage != null ? `Hamster di Kandang ${cage + 1}` : 'Semua hamster') : views.find((h) => h.id === target).name
    say(`${who} ${label}`)
  }

  // Kuaci HANYA disebar di satu kandang aktif (`activeCage`), biayanya untuk 1 kandang. Koordinatnya dibatasi di dalam
  // kandang itu, dan hanya hamster di kandang tersebut yang dikerahkan (tidak ada hamster lain yang menyeberang).
  const seedCost = SPRINKLE_COST
  const sprinkle = () => {
    const k = activeCage
    if (coins < seedCost) return say(`Koin kurang untuk sebar kuaci (butuh ${seedCost} 🪙)`)
    setCoins((c) => c - seedCost)
    const C = cageCenter(k)
    const arr = Array.from({ length: 7 }, () => ({ id: ++seedId.current, x: C.x + rnd(-3, 3), z: C.z + rnd(-1.2, 1.2) }))
    setSeeds((sd) => [...sd, ...arr])
    send('seeds', `berlari mengejar kuaci 🌻 (−${seedCost} 🪙)`, k)
  }
  // Pilih kandang target kuaci (jika kamera sedang fokus ke satu kandang, kamera ikut pindah)
  const pickSeedCage = (i) => { setSeedCage(i); if (typeof focus.k === 'number') focusCam(i) }
  // Memilih hamster juga menjadikan kandangnya target kuaci (saat kamera mode "Semua")
  const selectHam = useCallback((id) => {
    setSelected(id)
    const hv = id && world.current.ham[id]
    if (hv) setSeedCage(hv.cageIndex ?? 0)
  }, [])

  // Hamster memakan kuaci: kuaci hilang, hunger & happiness hamster yang makan naik
  // (koin sesuai spesies dihitung di <Hamster>: SEED_COIN × rate)
  const onEat = useCallback((sid, hamId) => {
    setSeeds((s) => s.filter((x) => x.id !== sid))
    setEaten((n) => n + 1)
    setHamsters((hs) => hs.map((h) => (h.id === hamId ? { ...h, ...eatEffect(h) } : h)))
  }, [])
  const onEarn = useCallback((n) => setCoins((c) => c + n), [])
  // Selesai main wahana: hamster jadi lebih lapar & kotor
  const onWear = useCallback((id) => {
    setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, ...applyRideWear(h) } : h)))
  }, [])
  // Hamster selesai menyeberang terowongan penghubung: simpan kandang barunya
  const onCage = useCallback((id, k) => {
    setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, cageIndex: k } : h)))
  }, [])
  // Kandang untuk hamster baru: kandang yang sedang difokuskan kamera; jika tampilan "Semua", kandang paling lengang
  // di antara kandang yang terhubung (lewat terowongan yang sudah dibeli) dengan hamster terpilih (atau kandang 1)
  const pickAdoptCage = () => {
    if (typeof focus.k === 'number' && focus.k < cageCount) return focus.k
    const cnt = Array.from({ length: cageCount }, () => 0)
    hamsters.forEach((h) => { cnt[Math.min(h.cageIndex ?? 0, cageCount - 1)]++ })
    const selH = views.find((h) => h.id === selected)
    const from = Math.min(selH ? selH.cageIndex ?? 0 : 0, cageCount - 1)
    const group = [from], q = [from]
    while (q.length) {
      const c = q.shift()
      neighborsOf(c, cageCount, unlockedBridges).forEach((j) => { if (!group.includes(j)) { group.push(j); q.push(j) } })
    }
    return group.reduce((best, k) => (cnt[k] < cnt[best] ? k : best), group[0])
  }
  const buyCage = () => {
    if (cageCount >= CAGE_MAX) return
    const price = CAGE_PRICES[cageCount]
    if (coins < price) return say(`Koin kurang (butuh ${price.toLocaleString('id-ID')} 🪙)`)
    setCoins((c) => c - price)
    setCageCount(cageCount + 1)
    focusCam('all')
    say(`Kandang ${cageCount + 1} terbuka! Kapasitas ${capacityFor(cageCount + 1)} hamster 🏠`, 3200)
  }
  const buyBridge = (b, i) => {
    const price = BRIDGE_PRICES[i]
    if (unlockedBridges.includes(b.id)) return
    if (b.a >= cageCount || b.b >= cageCount) return say('Buka kedua kandang dulu sebelum membeli terowongannya')
    if (coins < price) return say(`Koin kurang (butuh ${price.toLocaleString('id-ID')} 🪙)`)
    setCoins((c) => c - price)
    setUnlockedBridges((u) => [...u, b.id])
    say(`Terowongan Kandang ${b.a + 1} ↔ Kandang ${b.b + 1} terpasang 🚇`, 3000)
  }
  const onFun = useCallback((id, n) => {
    setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, happiness: Math.min(100, h.happiness + n) } : h)))
  }, [])

  const upgrade = (key) => {
    const cost = upgradeCost(key, levels[key])
    if (cost == null || coins < cost) return
    setCoins((c) => c - cost)
    setLevels((l) => ({ ...l, [key]: l[key] + 1 }))
    say(`${RIDES[key].label} naik ke Lv. ${levels[key] + 1} ✨`)
  }

  const patch = (id, fn) => setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, ...fn(h) } : h)))

  // ---- Modal sikat: koin baru dipotong SETELAH progres di dalam modal mencapai 100% ----
  const brush = (h) => {
    if (h.hygiene >= 99) return say(`${h.name} sudah bersih ✨`)
    if (coins < BRUSH_COST) return say(`Koin kurang (${BRUSH_COST} 🪙)`)
    initAudio()
    setBrushFor(h.id)
  }
  const closeBrush = useCallback(() => setBrushFor(null), [])
  const finishBrush = (id) => {
    const h = views.find((v) => v.id === id)
    setBrushFor(null)
    if (!h) return
    setCoins((c) => Math.max(0, c - BRUSH_COST))
    patch(id, (x) => ({ hygiene: Math.min(100, x.hygiene + BRUSH_GAIN), happiness: Math.min(100, x.happiness + 3) }))
    chirp(h.voice)
    say(`${h.name} bersih dan wangi ✨`)
  }
  // Hamster hilang (mis. reset progres) -> tutup modal sikat
  useEffect(() => { if (brushFor && !views.some((v) => v.id === brushFor)) setBrushFor(null) }, [views, brushFor])

  const medicate = (h) => {
    if (!h.isSick) return say(`${h.name} sedang sehat`)
    if (coins < MED_COST) return say(`Koin kurang (${MED_COST} 🪙)`)
    initAudio()
    setCoins((c) => c - MED_COST)
    patch(h.id, (x) => ({ isSick: false, health: Math.min(100, x.health + 20) }))
    chirp(h.voice)
    say(`${h.name} sembuh 💊`)
  }

  const sellHamster = (h) => {
    if (hamsters.length <= 1) return say('Tidak bisa menjual hamster terakhir')
    const v = sellValue(h, gameNow())
    if (!window.confirm(`Jual ${h.name} seharga ${v} 🪙?`)) return
    setHamsters((hs) => hs.filter((x) => x.id !== h.id))
    setCoins((c) => c + v)
    setSelected(null)
    say(`${h.name} dijual +${v} 🪙`)
  }

  const adoptSpecies = (sp) => {
    const price = RARITY[sp.tier].price
    if (hamsters.length >= maxHam) return say(`Kandang penuh (${maxHam}/${maxHam}), jual hamster atau buka kandang baru`)
    if (coins < price) return say(`Koin kurang (butuh ${price.toLocaleString('id-ID')} 🪙)`)
    initAudio()
    const h = {
      ...makeHamster({ id: nextId(), name: pickName(), code: sp.code, bornAt: gameNow() - STAGE_MS.adult - 3600000 }),
      start: spawnSpot(), yaw: rnd(-3, 3), cageIndex: pickAdoptCage(),
    }
    setCoins((c) => c - price)
    setHamsters((hs) => [...hs, h])
    setSeen((s) => (s.includes(sp.code) ? s : [...s, sp.code]))
    say(`${h.name} (${sp.name}) bergabung di kandang 🎉`)
    chirp(h.voice)
  }

  const doBreed = (aId, bId) => {
    const A = views.find((h) => h.id === aId), B = views.find((h) => h.id === bId)
    const t = gameNow()
    const block = breedBlock(A, B, { now: t, coins, count: hamsters.length, max: maxHam })
    if (block) return say(block)
    initAudio()
    const res = rollOffspring(A, B, Math.random, seen)
    const sp = SPECIES_BY_CODE[res.code]
    // Bayi lahir di kandang induk A; `start` lokal terhadap kandang itu
    const kA = A.cageIndex ?? 0, cA = cageCenter(kA)
    const pa = world.current.pos[A.id], pb = world.current.pos[B.id]
    const same = kA === (B.cageIndex ?? 0)
    const mid = pa
      ? [THREE.MathUtils.clamp((same && pb ? (pa.x + pb.x) / 2 : pa.x) - cA.x, -5.4, 5.4), 0, THREE.MathUtils.clamp((same && pb ? (pa.z + pb.z) / 2 : pa.z) - cA.z, -3.4, 3.4)]
      : spawnSpot()
    const baby = {
      ...makeHamster({
        id: nextId(), name: pickName(), code: res.code, generation: Math.max(A.generation, B.generation) + 1,
        parentIds: [A.id, B.id], parentNames: [A.name, B.name], bornAt: t,
      }),
      start: mid, yaw: rnd(-3, 3), cageIndex: kA,
    }
    setCoins((c) => c - breedFee(A, B))
    setHamsters((hs) => [
      ...hs.map((h) => (h.id === A.id || h.id === B.id
        ? { ...h, breedsLeft: h.breedsLeft - 1, cdUntil: t + BREED_CD_MS, hunger: Math.max(0, h.hunger - 15) } : h)),
      baby,
    ])
    setSeen((s) => (s.includes(res.code) ? s : [...s, res.code]))
    chirp(baby.voice)
    setBreedFor(null)
    setSelected(baby.id)
    say(`🎉 ${baby.name} lahir: ${sp.name} (${sp.rarity})${res.isNew ? ' — spesies baru di Ensiklopedia 📖' : ''}`, 4200)
  }

  const resetProgress = () => {
    if (!window.confirm('Reset semua progres (koin, hamster, kandang, terowongan, level wahana, ensiklopedia)?')) return
    const d = defaultSave()
    setCoins(d.coins)
    setHamsters(d.hamsters.map((h) => withRuntime(h)))
    setCageCount(1)
    setSeedCage(0)
    setUnlockedBridges([])
    setDeaths(0)
    setEpoch((e) => e + 1)
    world.current.claimed.clear()
    world.current.wheels.forEach((w) => { w.occ = null })
    focusCam(0)
    setLevels(d.levels)
    setSeen(d.seen)
    setEaten(0)
    setSeeds([])
    setSelected(null)
    setBreedFor(null)
    setBrushFor(null)
  }

  const sel = views.find((h) => h.id === selected) || null
  const owned = useMemo(() => hamsters.reduce((m, h) => ({ ...m, [h.code]: (m[h.code] || 0) + 1 }), {}), [hamsters])
  const [phIc, phName] = phaseOf(hour)
  const brushH = brushFor ? views.find((v) => v.id === brushFor) : null

  return (
    <div className={`relative w-screen h-screen overflow-hidden bg-amber-100`}>
      <Canvas shadows dpr={[1, 2]} camera={{ position: camInit.pos, fov: 45 }} onPointerMissed={() => setSelected(null)}>
        <Scene world={world} seeds={seeds} hamsters={views} unlockedBridges={unlockedBridges} onEat={onEat} onEarn={onEarn} onFun={onFun} onWear={onWear}
          selected={selected} onSelect={selectHam} labelMode={labelMode}
          cageCount={cageCount} onCage={onCage} focus={focus} camTarget={camInit.target} epoch={epoch} />
      </Canvas>

      <div className={`absolute top-0 inset-x-0 ${compact ? 'p-2' : 'p-3'} flex flex-wrap items-center justify-between gap-3 pointer-events-none`}>
        <div className={`pointer-events-auto rounded-2xl bg-amber-900/85 text-amber-50 shadow-lg ${compact ? 'px-3 py-1.5' : 'px-4 py-2'}`}>
          {!compact && <div className="font-bold text-lg leading-tight">Hamster Tycoon 3D Lab</div>}
          <div className="flex items-center gap-3 text-sm">
            <span className="font-bold text-amber-200">🪙 {coins.toLocaleString('id-ID')}</span>
            <span className="text-xs opacity-80">🐹 {hamsters.length}/{maxHam}</span>
            {!compact && <span className="text-xs opacity-80">Kuaci termakan: {eaten} 🌻</span>}
            {!compact && deaths > 0 && <span className="text-xs opacity-80" title="Hamster yang telah meninggal">🕊️ {deaths}</span>}
            <span className="text-xs opacity-80">{phIc} {phName} {hhmm(hour)}</span>
          </div>
        </div>
        {!compact && (
          <>
        <div className="pointer-events-auto flex flex-wrap gap-2 justify-center">
          <Btn onClick={() => send('slide', 'naik perosotan 🎢')}>🎢 Suruh Naik Perosotan</Btn>
          <Btn onClick={() => send('wheel', 'lari di roda 🎡')}>🎡 Suruh Lari di Roda</Btn>
          <Btn onClick={() => send('tunnel', 'masuk terowongan 🚇')}>🚇 Masuk Terowongan</Btn>
          <Btn onClick={sprinkle}>🌻 Sebar Kuaci · Kandang {activeCage + 1} · {seedCost} 🪙</Btn>
          {cageCount > 1 && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-2xl bg-amber-900/85 text-amber-50 shadow-lg text-xs">
              <span className="font-semibold px-1">🎯 Target kuaci</span>
              {Array.from({ length: cageCount }, (_, i) => (
                <button key={i} onClick={() => pickSeedCage(i)} title={`Sebar kuaci ke Kandang ${i + 1} (${CAGE_NAMES[i]})`}
                  className={`px-2 py-0.5 rounded-lg font-bold ${i === activeCage ? 'bg-amber-400 text-amber-950' : 'bg-amber-50/15 hover:bg-amber-50/30'}`}>{i + 1}</button>
              ))}
            </div>
          )}
          {unlockedBridges.length > 0 && <Btn onClick={() => send('switchCage', 'pindah kandang 🚇')}>🔀 Pindah Kandang</Btn>}
        </div>
        <div className="pointer-events-auto flex flex-wrap gap-2">
          <Btn onClick={() => setBookOpen(true)}>📖 Ensiklopedia &amp; Toko 50 Spesies</Btn>
          <Btn onClick={() => setShopOpen((v) => !v)}>🏪 Upgrade Wahana</Btn>
          <div className="flex items-center gap-1 px-2 py-1 rounded-2xl bg-amber-900/85 text-amber-50 shadow-lg text-xs">
            <span className="font-semibold px-1">🎥 Kamera</span>
            {Array.from({ length: cageCount }, (_, i) => (
              <button key={i} onClick={() => focusCam(i)} className="px-2 py-0.5 rounded-lg bg-amber-50/15 hover:bg-amber-50/30 font-bold" title={`Zoom ke Kandang ${i + 1} (${CAGE_NAMES[i]})`}>{i + 1}</button>
            ))}
            <button onClick={() => focusCam('all')} className="px-2 py-0.5 rounded-lg bg-amber-50/15 hover:bg-amber-50/30 font-bold">Semua</button>
          </div>
          <Btn onClick={() => setLabelMode((m) => (m === 'all' ? 'selected' : m === 'selected' ? 'off' : 'all'))}>
            🏷️ Label: {labelMode === 'all' ? 'Semua' : labelMode === 'selected' ? 'Terpilih' : 'Mati'}
          </Btn>
          <Btn onClick={() => { initAudio(); setSound((v) => !v) }}>{sound ? '🔊 Suara' : '🔇 Senyap'}</Btn>
        </div>
          </>
        )}
      </div>

      {shopOpen && (
        <div className={`absolute overflow-y-auto rounded-3xl bg-amber-50/95 text-amber-950 shadow-2xl backdrop-blur p-4 space-y-5 ${compact ? 'right-2 top-12 w-[min(24rem,calc(100vw-1rem))] max-h-[calc(100dvh-9.5rem)]' : 'right-3 top-24 w-[22rem] max-w-[calc(100vw-1.5rem)] max-h-[70vh]'}`}>
          <div className="flex items-center justify-between">
            <div className="font-bold text-lg">🏪 Upgrade Wahana</div>
            <button onClick={() => setShopOpen(false)} className="px-2 py-0.5 rounded-lg hover:bg-amber-200 font-bold" aria-label="Tutup toko">✕</button>
          </div>

          <section className="rounded-2xl bg-white/80 p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="font-semibold">🏠 Ekspansi Kandang (Kandang ke-2 s/d ke-4)</div>
              <div className="text-sm font-bold">{cageCount}/{CAGE_MAX}</div>
            </div>
            <div className="flex gap-1 my-1.5">
              {Array.from({ length: CAGE_MAX }, (_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i < cageCount ? 'bg-amber-500' : 'bg-amber-200'}`} />
              ))}
            </div>
            <div className="text-xs opacity-75 mb-2">
              Kapasitas sekarang {maxHam} hamster. Tiap kandang baru +{CAGE_CAP_BONUS} kapasitas. Terowongan penghubung dibeli terpisah di bawah.
              Harga: {CAGE_PRICES.slice(1).map((p) => p.toLocaleString('id-ID')).join(' / ')} 🪙.
            </div>
            <button
              onClick={buyCage}
              disabled={cageCount >= CAGE_MAX || coins < CAGE_PRICES[cageCount]}
              className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                cageCount < CAGE_MAX && coins >= CAGE_PRICES[cageCount] ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
            >
              {cageCount >= CAGE_MAX ? 'Semua kandang terbuka ⭐'
                : `Buka Kandang ${cageCount + 1} (${CAGE_NAMES[cageCount]}) — ${CAGE_PRICES[cageCount].toLocaleString('id-ID')} 🪙 · +${CAGE_CAP_BONUS} kapasitas`}
            </button>
          </section>

          <section className="rounded-2xl bg-white/80 p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="font-semibold">🚇 Terowongan Penghubung</div>
              <div className="text-sm font-bold">{unlockedBridges.length}/{BRIDGES.length}</div>
            </div>
            <div className="text-xs opacity-75 my-1.5">
              Dibeli terpisah dari kandang. Hamster hanya bisa menyeberang lewat terowongan yang sudah terhubung.
            </div>
            <div className="space-y-2">
              {BRIDGES.map((b, i) => {
                const price = BRIDGE_PRICES[i], bought = unlockedBridges.includes(b.id), open = b.a < cageCount && b.b < cageCount
                const can = open && !bought && coins >= price
                return (
                  <div key={b.id} className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold whitespace-nowrap">Kandang {b.a + 1} ↔ Kandang {b.b + 1}</div>
                    <button onClick={() => buyBridge(b, i)} disabled={!can}
                      className={`flex-1 py-1 rounded-xl text-xs font-semibold transition active:scale-95 ${
                        bought ? 'bg-emerald-100 text-emerald-800 cursor-default'
                          : can ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
                      {bought ? 'Terhubung ✓' : !open ? 'Terkunci' : `Beli Terowongan — ${price.toLocaleString('id-ID')} 🪙`}
                    </button>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="space-y-3">
            {Object.keys(RIDES).map((key) => {
              const r = RIDES[key], lv = levels[key], cost = upgradeCost(key, lv)
              const can = cost != null && coins >= cost
              return (
                <div key={key} className="rounded-2xl bg-white/80 p-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">{r.icon} {r.label}</div>
                    <div className="text-sm font-bold">Lv. {lv}/{MAX_LEVEL}</div>
                  </div>
                  <div className="flex gap-1 my-1.5">
                    {Array.from({ length: MAX_LEVEL }, (_, i) => (
                      <span key={i} className={`h-2 flex-1 rounded-full ${i < lv ? 'bg-amber-500' : 'bg-amber-200'}`} />
                    ))}
                  </div>
                  <div className="text-xs opacity-75 mb-2">+{r.base * lv} 🪙 × rate hamster, {r.unit}</div>
                  <button
                    onClick={() => upgrade(key)}
                    disabled={!can}
                    className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                      can ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
                  >
                    {cost == null ? 'Level maksimal ⭐' : `Naik ke Lv. ${lv + 1} — ${cost.toLocaleString('id-ID')} 🪙`}
                  </button>
                </div>
              )
            })}
          </section>

          <button
            onClick={() => { setShopOpen(false); setBookOpen(true) }}
            className="w-full py-2 rounded-xl bg-white/80 hover:bg-white text-sm font-semibold shadow-sm"
          >
            🐹 Adopsi hamster baru: buka Ensiklopedia &amp; Toko 50 Spesies
          </button>

          <button onClick={resetProgress} className="text-xs underline opacity-60 hover:opacity-100">Reset progres</button>
        </div>
      )}

      {toast && (
        <div className={`absolute ${compact ? 'top-14' : 'top-24'} left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-white/90 text-amber-900 text-sm font-semibold shadow-lg pointer-events-none max-w-[calc(100vw-1.5rem)] text-center`}>
          {toast}
        </div>
      )}

      {compact && (
        <div className="absolute bottom-0 inset-x-0 z-20 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pointer-events-none">
          <div className="pointer-events-auto rounded-2xl bg-amber-900/80 backdrop-blur p-1.5 space-y-1.5 shadow-xl">
            <div className="flex gap-1.5 overflow-x-auto">
              <MBtn onClick={() => send('slide', 'naik perosotan 🎢')}>🎢 Perosotan</MBtn>
              <MBtn onClick={() => send('wheel', 'lari di roda 🎡')}>🎡 Roda</MBtn>
              <MBtn onClick={() => send('tunnel', 'masuk terowongan 🚇')}>🚇 Terowongan</MBtn>
              <MBtn onClick={sprinkle}>🌻 Kuaci · Kandang {activeCage + 1} · {seedCost} 🪙</MBtn>
              {cageCount > 1 && (
                <div className="shrink-0 flex items-center gap-1 px-1.5 py-1 rounded-xl bg-amber-50/15 text-amber-50 text-[11px]">
                  <span className="font-semibold">🎯</span>
                  {Array.from({ length: cageCount }, (_, i) => (
                    <button key={i} onClick={() => pickSeedCage(i)}
                      className={`px-2 py-0.5 rounded-lg font-bold ${i === activeCage ? 'bg-amber-400 text-amber-950' : 'bg-amber-50/20'}`}>{i + 1}</button>
                  ))}
                </div>
              )}
              {unlockedBridges.length > 0 && <MBtn onClick={() => send('switchCage', 'pindah kandang 🚇')}>🔀 Pindah</MBtn>}
            </div>
            <div className="flex gap-1.5 overflow-x-auto">
              <MBtn onClick={() => setBookOpen(true)}>📖 Toko Spesies</MBtn>
              <MBtn onClick={() => setShopOpen((v) => !v)}>🏪 Upgrade</MBtn>
              <div className="shrink-0 flex items-center gap-1 px-1.5 py-1 rounded-xl bg-amber-50/15 text-amber-50 text-[11px]">
                <span className="font-semibold">🎥</span>
                {Array.from({ length: cageCount }, (_, i) => (
                  <button key={i} onClick={() => focusCam(i)} className="px-2 py-0.5 rounded-lg bg-amber-50/20 font-bold" title={`Zoom ke Kandang ${i + 1} (${CAGE_NAMES[i]})`}>{i + 1}</button>
                ))}
                <button onClick={() => focusCam('all')} className="px-2 py-0.5 rounded-lg bg-amber-50/20 font-bold">Semua</button>
              </div>
              <MBtn onClick={() => setLabelMode((m) => (m === 'all' ? 'selected' : m === 'selected' ? 'off' : 'all'))}>
                🏷️ {labelMode === 'all' ? 'Semua' : labelMode === 'selected' ? 'Terpilih' : 'Mati'}
              </MBtn>
              <MBtn onClick={() => { initAudio(); setSound((v) => !v) }}>{sound ? '🔊' : '🔇'}</MBtn>
            </div>
          </div>
        </div>
      )}

      {sel ? (
        <ProfileCard
          compact={compact} h={sel} now={now} coins={coins}
          onClose={() => setSelected(null)}
          onBrush={() => brush(sel)}
          onMed={() => medicate(sel)}
          onBreed={() => setBreedFor(sel.id)}
          onSell={() => sellHamster(sel)}
        />
      ) : !compact ? (
        <div className="absolute bottom-3 inset-x-0 flex justify-center pointer-events-none px-3">
          <div className="px-4 py-2 rounded-2xl bg-white/80 text-amber-900 text-sm shadow-lg backdrop-blur text-center">
            Klik hamster untuk melihat profil &amp; merawatnya. Seret untuk memutar kamera, gulir untuk zoom.
          </div>
        </div>
      ) : null}

      {brushH && (
        <BrushModal key={brushH.id} h={brushH} onClose={closeBrush} onDone={finishBrush} />
      )}
      {breedFor && (
        <BreedModal aId={breedFor} views={views} coins={coins} now={now} maxHam={maxHam} onClose={() => setBreedFor(null)} onBreed={doBreed} />
      )}
      {bookOpen && (
        <SpeciesBook coins={coins} count={hamsters.length} max={maxHam} seen={seen} owned={owned} onAdopt={adoptSpecies} onClose={() => setBookOpen(false)} />
      )}
    </div>
  )
}
