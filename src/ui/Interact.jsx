import { useEffect, useRef, useState } from 'react'
import { SPECIES_BY_CODE } from '../data/species50'
import { PLAY_SECS, playCoins } from '../data/interaction'
import { HamsterPhoto } from './BrushModal'
import { CLOSE_BTN } from './Panels'

const fmtHM = (ms) => { const m = Math.floor(ms / 60000), h = Math.floor(m / 60); return h > 0 ? `${h} jam ${m % 60} menit` : `${m} menit` }

/* ===================== POPUP PENDAPATAN OFFLINE ===================== */
export function OfflineModal({ info, onClaim }) {
  return (
    <div className="absolute inset-0 z-[60] grid place-items-center bg-black/40 p-3">
      <div className="w-full max-w-sm rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-5 text-center">
        <div className="text-5xl">🐹💤</div>
        <div className="mt-2 text-xl font-bold">Selamat datang kembali!</div>
        <div className="mt-1 text-sm opacity-80">
          Selama kamu pergi {fmtHM(info.ms)}, {info.workers} hamstermu terus bermain di wahana dan menghasilkan:
        </div>
        <div className="mt-3 text-3xl font-black text-amber-600">+{info.coins.toLocaleString('id-ID')} 🪙</div>
        {info.capped && <div className="mt-1 text-[11px] font-semibold text-amber-700">Sudah mencapai batas offline (maks. 8 jam · {(info.max || info.coins).toLocaleString('id-ID')} 🪙)</div>}
        <button onClick={onClaim} className="mt-4 w-full py-2.5 rounded-xl font-bold bg-amber-500 text-white hover:bg-amber-600 active:scale-95 transition">Ambil</button>
        <div className="mt-2 text-[11px] opacity-60">Pendapatan terbesar tetap didapat saat kamu bermain. Upgrade wahana &amp; tambah hamster untuk menaikkan batas offline.</div>
      </div>
    </div>
  )
}

/* ===================== MINI-GAME: TANGKAP KUACI =====================
   Kuaci berjatuhan; geser hamster (seret / gerakkan mouse) untuk menangkapnya. Kuaci emas ✨ bernilai 3.
   Elemen kuaci digerakkan langsung lewat ref (tanpa render ulang React tiap frame) supaya ringan di HP. */
export function CatchGame({ h, compact, onClose, onFinish }) {
  const sp = SPECIES_BY_CODE[h.code]
  const area = useRef(null), ham = useRef(null), layer = useRef(null)
  const st = useRef({ x: 0.5, seeds: [], t: 0, spawn: 0, score: 0, id: 0, over: false })
  const [score, setScore] = useState(0)
  const [left, setLeft] = useState(PLAY_SECS)
  const [over, setOver] = useState(false)

  useEffect(() => {
    let raf = 0, last = performance.now()
    const S = st.current
    S.start = last
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const A = area.current, L = layer.current
      if (!A || !L || S.over) return
      const W = A.clientWidth, H = A.clientHeight, hw = Math.min(110, W * 0.22)
      S.t = (now - S.start) / 1000 // timer memakai jam nyata (HP lambat tidak memperpanjang ronde)
      const speed = 0.38 + Math.min(0.5, S.t / PLAY_SECS * 0.5) // tinggi area per detik, makin cepat
      S.spawn -= dt
      if (S.spawn <= 0) {
        S.spawn = Math.max(0.28, 0.6 - S.t * 0.015)
        const gold = Math.random() < 0.12
        const el = document.createElement('div')
        el.textContent = gold ? '🌟' : '🌻'
        el.style.cssText = 'position:absolute;left:0;top:0;font-size:26px;line-height:1;will-change:transform;pointer-events:none'
        L.appendChild(el)
        S.seeds.push({ id: ++S.id, x: 0.06 + Math.random() * 0.88, y: -0.05, v: speed * (0.85 + Math.random() * 0.3), gold, el })
      }
      const hx = S.x * W, catchY = H - hw * 0.75
      S.seeds = S.seeds.filter((s) => {
        s.y += s.v * dt
        const px = s.x * W, py = s.y * H
        if (py >= catchY && py <= catchY + 40 && Math.abs(px - hx) < hw * 0.55) {
          S.score += s.gold ? 3 : 1
          setScore(S.score)
          s.el.remove(); return false
        }
        if (py > H) { s.el.remove(); return false }
        s.el.style.transform = `translate(${px - 13}px, ${py - 13}px)`
        return true
      })
      if (ham.current) ham.current.style.transform = `translateX(${hx - hw / 2}px)`
      const remain = Math.max(0, PLAY_SECS - S.t)
      setLeft((v) => (Math.ceil(remain) !== v ? Math.ceil(remain) : v))
      if (remain <= 0) { S.over = true; S.seeds.forEach((s) => s.el.remove()); S.seeds = []; setOver(true); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); S.seeds.forEach((s) => s.el.remove()) }
  }, [])

  const move = (e) => {
    const A = area.current
    if (!A) return
    const r = A.getBoundingClientRect()
    st.current.x = Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width))
  }
  const coins = playCoins(h, score)
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/40 p-2">
      <div className={`w-full max-w-[min(30rem,calc(100vw-1rem))] rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 ${compact ? 'text-xs' : 'text-sm'}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-lg truncate">🎮 Tangkap Kuaci · {h.name}</div>
            <div className="opacity-75">Geser hamster untuk menangkap kuaci. 🌟 = 3 poin.</div>
          </div>
          {over && <button onClick={() => onClose()} className={CLOSE_BTN} aria-label="Tutup">✕</button>}
        </div>
        <div className="flex justify-between font-bold mt-1"><span>⏱️ {left} dtk</span><span>🌻 {score}</span></div>
        <div ref={area} onPointerMove={move} onPointerDown={move}
          className="relative mt-1 h-[min(20rem,55dvh)] rounded-2xl overflow-hidden bg-gradient-to-b from-sky-100 to-amber-100 ring-2 ring-white select-none"
          style={{ touchAction: 'none' }}>
          <div ref={layer} className="absolute inset-0" />
          <div ref={ham} className="absolute bottom-1 left-0 w-[min(110px,22%)] aspect-square pointer-events-none">
            <HamsterPhoto sp={sp} className="w-full h-full" />
          </div>
          {over && (
            <div className="absolute inset-0 grid place-items-center bg-white/70">
              <div className="text-center">
                <div className="text-2xl font-black">Selesai! 🎉</div>
                <div className="mt-1">Tertangkap <b>{score}</b> poin → <b>+{coins.toLocaleString('id-ID')} 🪙</b></div>
                <div className="opacity-75">+ ikatan &amp; keceriaan {h.name}</div>
                <button onClick={() => onFinish(score)} className="mt-3 px-5 py-2 rounded-xl font-bold bg-amber-500 text-white hover:bg-amber-600 active:scale-95">Ambil hadiah</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
