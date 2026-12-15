import React, { useMemo, useRef } from 'react'
import { AGE_SCALE, speciesVisual } from '../data/species50'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { useFrame } from '@react-three/fiber'
import { cosmeticItem } from '../data/gameplay'

/* ========================== MODEL HAMSTER ============================
   Model 3D: 1 file .glb per SPESIES (bukan per warna), dimuat lewat useGLTF(vis.model):
     /public/models/campbell.glb · /public/models/syrian.glb · /public/models/DragonHamster.glb
   Tiap instance: scene di-clone, material di-clone, lalu material.color.set(tint varian).
   Daftar model, spesies & 5 warna tiap tier ada di data/species50.js.

   Kontrak model: berdiri di y=0, menghadap sumbu +Z. Komponen <Hamster>
   (AI, gerak, kurva, label) TIDAK perlu diubah. `anim.current` berisi:
   speed (frekuensi kaki, 0 = diam), slide (pose meluncur),
   eat (mengunyah), hop (lompatan kecil saat diklik, 1 -> 0).
   ===================================================================== */
// Model TIDAK lagi dimuat semuanya di awal (±36 MB). Hanya spesies yang dimiliki pemain yang dipramuat (lihat <App>);
// spesies baru dimuat saat pertama muncul, dibungkus <Suspense> per hamster agar adegan lain tetap tampil.
// Jika file model gagal diunduh (sinyal HP putus, dsb.), cukup hamster itu yang tidak tampil; seluruh game tidak ikut crash
class ModelBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: false } }
  static getDerivedStateFromError() { return { err: true } }
  componentDidCatch(e) { console.warn('[Hamster] model gagal dimuat:', e && e.message) }
  render() { return this.state.err ? null : this.props.children }
}
const preloadModelsFor = (list) => { const seen = new Set(); (list || []).forEach((h) => { const m = speciesVisual(h).model; if (m && !seen.has(m)) { seen.add(m); useGLTF.preload(m) } }) }

const Ball = ({ p = [0, 0, 0], s = [1, 1, 1], c, glow = 0, shiny = false, meshRef, rough = 0.95 }) => (
  <mesh ref={meshRef} position={p} scale={s} castShadow>
    <sphereGeometry args={[1, 24, 20]} />
    {shiny
      ? <meshPhysicalMaterial color={c} roughness={0.05} clearcoat={1} />
      : <meshStandardMaterial color={c} roughness={rough} emissive={c} emissiveIntensity={glow} />}
  </mesh>
)

// ---- Gait jalan "scurry": langkah pendek tapi cepat, menapak lantai, oleng halus. Semua angka bisa disetel di sini.
// `a.speed` dari <Hamster> = kecepatan dunia × 9 (maks 22), jadi kecepatan dunia = a.speed / WALK.speedScale.
const WALK = {
  speedScale: 9,    // a.speed = kecepatan dunia × 9 (lihat aksi 'goto' di <Hamster>)
  stepRate: 20,     // rad/dtk fase langkah per 1 satuan kecepatan dunia (≈ speed × 18–22): frekuensi langkah selaras kecepatan nyata
  swing: 0.36,      // sudut ayun maksimal tiap kaki (rad), rentang 0,30–0,42 = langkah pendek
  fullSpeed: 14,    // a.speed saat amplitudo gait penuh (di bawahnya langkah mengecil proporsional)
  bob: 0.016,       // pantulan vertikal badan MAKS (0,012–0,02): telapak tetap terlihat menapak lantai
  waddle: 0.08,     // oleng kiri-kanan badan (rad), searah fase langkah
  lean: 0.06,       // condong ke depan saat berlari cepat (rad)
  squash: 0.02,     // squash & stretch badan ±2%
  smooth: 8,        // laju peredaman kecepatan -> amplitudo (naik: respons cepat, turun: berhenti lebih halus)
}

function HamsterModel({ anim, species }) {
  const root = useRef()
  const phase = useRef(0)
  const spdRef = useRef(0)  // kecepatan animasi yang sudah diperhalus (a.speed melonjak 0 <-> 16 per aksi, ini tidak)
  const leanRef = useRef(0) // condong ke depan, diperhalus
  const gmRef = useRef(0) // 0..1 halus: masuk/keluar pose cuci muka
  const pawRef = useRef({ arm: [null, null], tip: [null, null] })
  const PW = useMemo(() => ({ S: new THREE.Vector3(), P: new THREE.Vector3(), D: new THREE.Vector3(), Z: new THREE.Vector3(0, 0, 1) }), [])
  // Identitas visual 3D dari katalog species50: model .glb per spesies + tint per varian warna
  const vis = useMemo(() => speciesVisual(species), [species])
  const { scene } = useGLTF(vis.model)

  // Uniforms shader per instance hamster agar tiap hamster bergerak independen
  const uniforms = useMemo(
    () => ({
      uPhase: { value: 0 },
      uStride: { value: 0 },  // intensitas gait 0..1 (bukan jarak)
      uSwing: { value: WALK.swing }, // sudut ayun kaki (rad) pada intensitas 1
      uMinY: { value: 0 },
      uHeight: { value: 1 },
    }),
    []
  )

  const clone = useMemo(() => {
    const c = SkeletonUtils.clone(scene) // clone aman untuk mesh biasa maupun skinned; geometri & tekstur tetap dibagi (ringan)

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

        // WAJIB clone material per instance sebelum diwarnai, agar warna antar-hamster tidak saling menimpa
        const cloneMat = (mat) => {
          const m = mat.clone()
          // Color tinting varian: #FFFFFF = warna tekstur asli .glb
          if (m.color) m.color.set(vis.tint)
          if (m.emissive && vis.glow > 0) {
            m.emissive.set(vis.emissive)
            m.emissiveIntensity = vis.glow
          }
          // Suntikkan animasi langkah kaki langsung di GPU
          m.onBeforeCompile = (shader) => {
            shader.uniforms.uPhase = uniforms.uPhase
            shader.uniforms.uStride = uniforms.uStride
            shader.uniforms.uSwing = uniforms.uSwing
            shader.uniforms.uMinY = uniforms.uMinY
            shader.uniforms.uHeight = uniforms.uHeight

            shader.vertexShader =
              `
              uniform float uPhase;
              uniform float uStride;
              uniform float uSwing;
              uniform float uMinY;
              uniform float uHeight;
              ` + shader.vertexShader

            shader.vertexShader = shader.vertexShader.replace(
              '#include <begin_vertex>',
              `
              #include <begin_vertex>
              float relY = clamp((transformed.y - uMinY) / max(0.001, uHeight), 0.0, 1.0);
              float footWeight = max(0.0, 1.0 - relY / 0.26);
              if (footWeight > 0.0 && uStride > 0.0001) {
                float w2 = footWeight * footWeight;
                // Gerakan langkah kaki diagonal bergantian (kiri-depan & kanan-belakang)
                float diag = (transformed.x >= 0.0 ? 1.0 : -1.0) * (transformed.z >= 0.0 ? 1.0 : -1.0);
                float stepWave = sin(uPhase) * diag;
                // Ayunan depan-belakang dengan SUDUT (uSwing rad) di sekitar pinggul = batas atas area kaki.
                // Memakai sudut (bukan jarak tetap) supaya langkah proporsional untuk model/ukuran apa pun.
                float ang = stepWave * uSwing * uStride * w2;
                float hipY = uMinY + 0.26 * uHeight;
                float dy = transformed.y - hipY;
                transformed.z -= dy * sin(ang);
                transformed.y = hipY + dy * cos(ang);
                // Telapak yang sedang diayun ke depan terangkat tipis (3% tinggi badan); telapak tumpu tetap di lantai
                transformed.y += max(0.0, cos(uPhase) * diag) * uStride * uHeight * 0.03 * w2;
              }
              `
            )
          }
          return m
        }
        child.material = Array.isArray(child.material) ? child.material.map(cloneMat) : cloneMat(child.material)
      }
    })

    // Ukuran badan dalam ruang `root` (dipakai menempatkan lengan khusus cuci muka)
    const fb = new THREE.Box3().setFromObject(c)
    c.userData.dims = { minX: fb.min.x, maxX: fb.max.x, minY: fb.min.y, maxY: fb.max.y, maxZ: fb.max.z }
    uniforms.uMinY.value = isFinite(minY) ? minY : 0
    uniforms.uHeight.value = isFinite(maxY - minY) && maxY > minY ? maxY - minY : 1

    return c
  }, [scene, uniforms, vis.tint, vis.emissive, vis.glow])

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05) // tab di-background lalu kembali: jangan loncat jauh
    const a = anim.current
    const t = state.clock.elapsedTime

    // --- Kecepatan animasi diperhalus: mulai berlari / berhenti = amplitudo naik-turun bertahap (tanpa tersentak) ---
    spdRef.current = THREE.MathUtils.damp(spdRef.current, a.slide ? 0 : a.speed, WALK.smooth, dt)
    if (a.speed < 0.1 && spdRef.current < 0.05) spdRef.current = 0 // benar-benar diam: kembali ke pose idle
    const v = spdRef.current
    const mv = THREE.MathUtils.clamp(v / WALK.fullSpeed, 0, 1) // intensitas gait 0..1 (langkah mengecil saat melambat)

    // Frekuensi langkah mengikuti kecepatan dunia sebenarnya (v / 9 × 20 rad/dtk): kaki tidak "meluncur" di lantai
    phase.current += dt * (v / WALK.speedScale) * WALK.stepRate
    if (phase.current > Math.PI * 2) phase.current -= Math.PI * 2 // sin(φ), sin(2φ), cos(2φ) tetap kontinu

    // Update parameter gerakan kaki di GPU
    uniforms.uPhase.value = phase.current
    gmRef.current = THREE.MathUtils.damp(gmRef.current, a.groom ? 1 : 0, 9, dt)
    const gm = gmRef.current
    uniforms.uStride.value = mv

    // Pantulan badan SANGAT tipis (maks WALK.bob): terendah saat telapak menjejak (φ = π/2 + nπ), tertinggi saat kaki bersilang.
    // Lompatan tinggi hanya dari `a.hop` (klik/sapaan) dan aksi Trampolin di <Hamster>, bukan dari jalan.
    const bob = WALK.bob * mv * (0.5 + 0.5 * Math.cos(phase.current * 2))
    const hopY = a.hop > 0 ? Math.sin(a.hop * Math.PI) * 0.28 : 0
    if (a.hop > 0) a.hop = Math.max(0, a.hop - dt * 2.6)

    // Condong ke depan hanya saat lari cepat (v ≥ ~6), diperhalus
    leanRef.current = THREE.MathUtils.damp(leanRef.current, WALK.lean * THREE.MathUtils.clamp((v - 6) / 14, 0, 1), 6, dt)

    if (root.current) {
      root.current.position.y = bob + hopY
      // Oleng kiri-kanan (waddle) searah langkah; amplitudo ikut mv sehingga mereda halus saat berhenti
      root.current.rotation.z = Math.sin(phase.current) * WALK.waddle * mv + gm * Math.cos(t * 10) * 0.06
      root.current.rotation.x = leanRef.current + (a.slide ? -0.25 : a.eat ? Math.sin(t * 16) * 0.09 : 0) + gm * (0.18 + Math.sin(t * 20) * 0.09) // condong lari + menunduk & mengangguk ritmis
      root.current.rotation.y = gm * Math.sin(t * 10) * 0.14 // menoleh kiri-kanan mengikuti tangan

      // Lengan/cakar khusus cuci muka: tersembunyi (skala 0) di bahu saat tidak grooming; saat grooming naik ke pipi & moncong dan mengusap melingkar bergantian
      const d = clone.userData.dims, pr = pawRef.current
      if (d) {
        const H = Math.max(0.05, d.maxY - d.minY), W = Math.max(0.05, (d.maxX - d.minX) / 2)
        // smoothstep masuk/keluar pose: tangan muncul/hilang halus, tanpa tarikan tajam
        const ge = gm * gm * (3 - 2 * gm)
        for (let i = 0; i < 2; i++) {
          const arm = pr.arm[i], tip = pr.tip[i]
          if (!arm || !tip) continue
          const sg = i === 0 ? -1 : 1 // 0 = kiri, 1 = kanan
          if (gm <= 0.01) { arm.visible = false; tip.visible = false; continue }
          arm.visible = true; tip.visible = true
          const sw = i === 0 ? Math.sin(t * 20) : Math.cos(t * 20), cw = i === 0 ? Math.cos(t * 20) : -Math.sin(t * 20) // gerak melingkar, kiri-kanan berbeda fase
          // Pangkal lengan: di sisi DALAM dada (X dipersempit), agak rendah, dekat badan (Z diperketat)
          PW.S.set(sg * W * 0.28, d.minY + H * 0.26, d.maxZ * 0.30)
          // Titik tangan: batas atas turun ~15% (0.61 -> 0.51), rentang X & Z dipersempit
          PW.P.set(
            sg * W * (0.30 - 0.10 * (0.5 + 0.5 * sw)),
            d.minY + H * (0.46 + 0.05 * cw),
            d.maxZ * (0.62 + 0.06 * sw),
          )
          PW.P.lerpVectors(PW.S, PW.P, ge)
          PW.D.subVectors(PW.P, PW.S)
          const len = Math.max(0.001, PW.D.length())
          arm.position.copy(PW.S).addScaledVector(PW.D, 0.5)
          arm.quaternion.setFromUnitVectors(PW.Z, PW.D.multiplyScalar(1 / len))
          arm.scale.set(H * 0.060 * ge, H * 0.060 * ge, len * 0.5 + H * 0.03)
          tip.position.copy(PW.P)
          tip.scale.setScalar(H * 0.050 * ge)
        }
      }

      // Idle: bernapas pelan. Berlari: badan memampat tipis (±WALK.squash) tiap telapak menjejak (2× per siklus); dua keadaan dicampur mulus oleh mv
      const breath = Math.sin(t * 2.5) * 0.02
      const stretch = 1 + breath * (1 - mv) + WALK.squash * mv * Math.cos(phase.current * 2)
      const invSqrt = 1 / Math.sqrt(stretch) // volume tetap: tinggi ±2%, lebar/dalam ∓1%
      root.current.scale.set(invSqrt, stretch, invSqrt)
    }
  })

  return (
    <group scale={vis.baseScale * (AGE_SCALE[species.stage] ?? 1)}>
      <group ref={root}>
        <primitive object={clone} />
        {/* sepasang lengan + telapak merah muda untuk cuci muka (leftPaw, rightPaw) */}
        {[0, 1].map((i) => (
          <group key={i}>
            <mesh ref={(m) => { pawRef.current.arm[i] = m }} visible={false} castShadow>
              <sphereGeometry args={[1, 16, 12]} />
              <meshStandardMaterial color={vis.tint} roughness={0.9} />
            </mesh>
            <mesh ref={(m) => { pawRef.current.tip[i] = m }} visible={false}>
              <sphereGeometry args={[1, 12, 10]} />
              <meshStandardMaterial color="#f4a6b8" roughness={0.8} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

/* ---- Tekstur kosmetik: digambar sekali per tema lalu disimpan (cache) ---- */
const heartPath = (x, cx, cy, s) => {
  x.beginPath(); x.moveTo(cx, cy + s * 0.9)
  x.bezierCurveTo(cx - s * 1.6, cy - s * 0.2, cx - s * 0.7, cy - s * 1.3, cx, cy - s * 0.5)
  x.bezierCurveTo(cx + s * 0.7, cy - s * 1.3, cx + s * 1.6, cy - s * 0.2, cx, cy + s * 0.9)
  x.closePath()
}
const starPath = (x, cx, cy, s) => {
  x.beginPath()
  for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = -Math.PI / 2 + (i * Math.PI) / 5; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r) }
  x.closePath()
}
const finishTex = (c, rep) => {
  const t = new THREE.CanvasTexture(c)
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 8 }
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
const BALLOON_TEX = new Map()
function balloonTexture(item) { // kulit balon bermotif: 'gores' = belang vertikal, 'dots' = pola bintang/hati
  if (BALLOON_TEX.has(item.id)) return BALLOON_TEX.get(item.id)
  const sk = item.skin, c = document.createElement('canvas')
  c.width = 512; c.height = 256
  const x = c.getContext('2d')
  if (sk.kind === 'gores') {
    const n = sk.colors.length * sk.repeat, w = 512 / n
    for (let i = 0; i < n; i++) { x.fillStyle = sk.colors[i % sk.colors.length]; x.fillRect(i * w, 0, w + 1, 256) }
  } else {
    x.fillStyle = sk.base; x.fillRect(0, 0, 512, 256)
    x.fillStyle = sk.dot
    for (let r = 0; r < 5; r++) for (let q = 0; q < 8; q++) {
      const cx = ((q + (r % 2) * 0.5) * 512) / 8 + 32, cy = ((r + 0.5) * 256) / 5
      if (sk.shape === 'heart') heartPath(x, cx, cy, 9); else starPath(x, cx, cy, 13)
      x.fill()
    }
  }
  const t = finishTex(c)
  BALLOON_TEX.set(item.id, t)
  return t
}
const applyBalloonSkin = (mat, id, defCol) => { // ganti tampilan material balon (default = warna per kandang)
  const it = cosmeticItem('balloon', id), sk = it && it.skin
  mat.map = null; mat.metalness = 0; mat.roughness = 0.55; mat.color.set(defCol)
  if (sk && (sk.kind === 'gores' || sk.kind === 'dots')) { mat.map = balloonTexture(it); mat.color.set('#ffffff') }
  else if (sk && sk.kind === 'solid') { mat.color.set(sk.color); mat.metalness = sk.metalness; mat.roughness = sk.roughness }
  mat.needsUpdate = true
}

export { ModelBoundary, preloadModelsFor, Ball, WALK, HamsterModel, heartPath, starPath, finishTex, BALLOON_TEX, balloonTexture, applyBalloonSkin }
