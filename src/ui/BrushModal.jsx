import { SPECIES_BY_CODE } from '../data/species50'
import { useEffect, useRef, useState } from 'react'
import { BREED_LABEL, BRUSH_COST } from '../data/gameplay'
import { chirp, initAudio } from '../core/audio'
import { CLOSE_BTN } from './Panels'

/* ---------------------------- Modal sikat/mandi ----------------------- */
const BRUSH_PX_PER_PCT = 16 // ~1600 px usapan = 100%
const DIRT_SPOTS = [[62, 84, 7], [138, 80, 6], [92, 70, 5], [112, 118, 8], [70, 126, 6], [132, 128, 5], [100, 142, 6]]

// Avatar hamster 2D (SVG) berwarna sp.tint dengan pendar sp.emissive/sp.glow; noda kotor memudar mengikuti progres
// Foto hamster dari /public/faces (latar transparan). Varian warna diwarnai seperti di 3D (warna × tekstur) lewat lapisan
// `multiply` yang di-mask dengan siluet foto itu sendiri, jadi latar tetap transparan. `dirt` 0..1 = noda kotor (layar mandi).
function HamsterPhoto({ sp, dirt = 0, className = '', style }) {
  const tinted = sp.tint && sp.tint.toUpperCase() !== '#FFFFFF'
  const mask = { WebkitMaskImage: `url("${sp.face}")`, maskImage: `url("${sp.face}")`, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' }
  return (
    <div className={`relative ${className}`} style={{ ...style, ...(sp.glow > 0 ? { filter: `drop-shadow(0 0 ${6 + sp.glow * 28}px ${sp.emissive})` } : null) }}>
      <img src={sp.face} alt={sp.name} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 w-full h-full object-contain select-none" />
      {tinted && <div className="absolute inset-0" style={{ ...mask, background: sp.tint, mixBlendMode: 'multiply' }} />}
      {dirt > 0.02 && (
        <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full" style={mask} aria-hidden="true">
          {DIRT_SPOTS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y + 15} r={r * 1.6} fill="#7a4f2e" opacity={Math.min(0.75, dirt * 0.75)} />)}
        </svg>
      )}
    </div>
  )
}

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
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2">
      <style>{`
        @keyframes bm-wiggle { 0%,100%{transform:rotate(-5deg) translateY(0) scale(1)} 25%{transform:rotate(5deg) translateY(-9px) scale(1.04,.97)} 50%{transform:rotate(-4deg) translateY(0) scale(.98,1.03)} 75%{transform:rotate(4deg) translateY(-6px) scale(1.03)} }
        @keyframes bm-float { 0%{opacity:0;transform:translate(-50%,-50%) scale(.4)} 20%{opacity:1} 100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(1.1)} }
      `}</style>
      <div className="w-full max-w-[min(26rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 space-y-2" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-1.5 bg-amber-50 flex items-start gap-3">
          {sp.face ? <HamsterPhoto sp={sp} className="w-11 h-11 shrink-0 rounded-xl bg-amber-100" />
            : <span className="w-11 h-11 rounded-full shrink-0 shadow-inner"
            style={{ background: sp.tint, boxShadow: sp.glow > 0 ? `0 0 ${6 + sp.glow * 28}px ${sp.emissive}` : undefined }} />}
          <div className="flex-1 min-w-0">
            <div className="font-bold text-lg leading-tight truncate">{h.name}</div>
            <div className="text-xs opacity-80 truncate">{BREED_LABEL[sp.breed]} · {sp.colorName}</div>
          </div>
          <button onClick={onClose} className={CLOSE_BTN} aria-label="Batal, tutup tanpa memotong koin">✕</button>
        </div>

        <div className="text-sm">
          <div className="font-semibold">Usap-usap hamster untuk membersihkan!</div>
          <div className="text-[11px] opacity-70">Tahan klik/sentuhan lalu gosok bolak-balik. Biaya {BRUSH_COST} koin baru dipotong setelah bersih.</div>
        </div>

        <div
          ref={areaRef}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={leave}
          className="relative h-[min(18rem,52dvh)] rounded-3xl overflow-hidden select-none cursor-none bg-gradient-to-b from-sky-100 via-amber-50 to-amber-200 shadow-inner ring-2 ring-white"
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
            <div ref={hamRef} className="relative h-full max-h-48 aspect-square"
              style={wiggle ? { animation: 'bm-wiggle .3s ease-in-out infinite' } : undefined}>
              {/* Foto hamster yang sedang dimandikan (spesies & warna sesuai hamster itu) */}
              {sp.face ? <HamsterPhoto sp={sp} dirt={Math.max(0, 1 - pct / 85)} className="w-full h-full" />
                : <HamsterAvatar sp={sp} happy={wiggle || pct >= 100} clean={pct} />}
              {sp.face && (wiggle || pct >= 100) && <span className="absolute -top-1 right-2 text-2xl">💖</span>}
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

export { BRUSH_PX_PER_PCT, DIRT_SPOTS, HamsterPhoto, HamsterAvatar, StarSvg, SpongeSvg, BrushModal }
