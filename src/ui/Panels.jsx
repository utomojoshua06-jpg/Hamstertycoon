import { useEffect, useState } from 'react'
import { COSMETICS, COSMETIC_KINDS, GUIDE_CHAPTERS, LOGIN_REWARDS, MISSION_BONUS_COINS, MISSION_TYPES, TUTORIAL_STEPS } from '../data/gameplay'

/* ======================== TAMPILAN RINGKAS (HP) ======================= */
// Aktif di layar sempit (< 768px, portrait) ATAU pendek (<= 500px tinggi, landscape HP). Murni urusan tata letak HUD.
const COMPACT_Q = '(max-width: 767px), (max-height: 500px)'
function useMedia(q) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : false)
  const [c, setC] = useState(get)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const mq = window.matchMedia(q), f = () => setC(mq.matches)
    f()
    if (mq.addEventListener) mq.addEventListener('change', f); else mq.addListener(f)
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', f); else mq.removeListener(f) }
  }, [q])
  return c
}
const useCompact = () => useMedia(COMPACT_Q)

// Overlay penuh saat HP berada di portrait: game dijeda sampai diputar ke landscape
function RotateOverlay({ onStart }) {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-amber-950/95 px-6 text-center text-amber-50 select-none" style={{ touchAction: 'none' }}>
      <style>{`@keyframes rot-phone{0%,15%{transform:rotate(0deg)}55%,100%{transform:rotate(-90deg)}}`}</style>
      <svg viewBox="0 0 64 64" width="96" height="96" aria-hidden="true" style={{ animation: 'rot-phone 2.6s ease-in-out infinite' }}>
        <rect x="19" y="6" width="26" height="52" rx="5" fill="none" stroke="#fde68a" strokeWidth="3" />
        <rect x="23" y="12" width="18" height="36" rx="1.5" fill="#fde68a" opacity="0.18" />
        <circle cx="32" cy="53" r="2" fill="#fde68a" />
      </svg>
      <div className="text-xl font-extrabold leading-snug">Putar HP ke Mode Landscape untuk Bermain</div>
      <div className="text-sm opacity-75">Permainan dijeda sampai layar dalam posisi mendatar.</div>
      <button onClick={onStart} className="px-5 py-2.5 rounded-2xl bg-amber-400 text-amber-950 font-bold shadow-lg active:scale-95 transition">
        ▶ Mulai / Layar Penuh
      </button>
    </div>
  )
}
// Tombol ✕ modal: tidak ikut menyusut, menempel di tepi kanan header sticky sehingga selalu terlihat di layar HP landscape
const CLOSE_BTN = 'shrink-0 sticky right-0 z-10 min-w-[2.25rem] min-h-[2.25rem] grid place-items-center rounded-lg bg-amber-200 hover:bg-amber-300 font-bold'
// Tombol kompak untuk dock bawah di HP
const MBtn = ({ onClick, children, title, disabled = false, hl = false }) => (
  <button onClick={onClick} title={title} disabled={disabled}
    className={`shrink-0 whitespace-nowrap px-2 py-1 rounded-lg text-[11px] leading-tight font-semibold shadow active:scale-95 transition ${
      disabled ? 'bg-white/40 text-amber-900/40 cursor-not-allowed' : 'bg-white/90 text-amber-900'} ${hl ? 'tut-ring' : ''}`}>
    {children}
  </button>
)

/* ================= TUTORIAL TERPANDU & BUKU PANDUAN ================== */
const TUT_CSS = `
@keyframes tut-pulse {
  0%, 100% { box-shadow: inset 0 0 0 3px #fbbf24, 0 0 0 0 rgba(251,191,36,.85); filter: brightness(1.05); }
  50% { box-shadow: inset 0 0 0 3px #f59e0b, 0 0 0 9px rgba(251,191,36,0); filter: brightness(1.25); }
}
.tut-ring { animation: tut-pulse 1s ease-in-out infinite; position: relative; z-index: 1; }
`

// Kartu instruksi kompak di pojok kanan-bawah (profil di kiri-bawah, target ada di HUD atas/bawah & di tengah kandang)
function TutorialCard({ step, compact }) {
  const st = TUTORIAL_STEPS[step - 1]
  if (!st) return null
  return (
    <div className={`absolute z-40 overflow-y-auto overflow-x-hidden rounded-2xl bg-amber-900/95 text-amber-50 shadow-2xl ring-2 ring-amber-300 break-words ${compact
      ? 'right-[max(0.5rem,env(safe-area-inset-right))] bottom-11 w-[min(15rem,40vw)] max-h-[calc(100dvh-6rem)] p-2 text-[11px] leading-snug'
      : 'right-3 bottom-3 w-[20rem] max-w-[calc(100vw-1.5rem)] max-h-[40vh] p-3 text-sm'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="font-extrabold text-amber-200">📘 Tutorial · {step}/{TUTORIAL_STEPS.length}</div>
        <div className="flex gap-1" aria-hidden="true">
          {TUTORIAL_STEPS.map((x) => (
            <span key={x.id} className={`h-1.5 w-3 rounded-full ${x.id < step ? 'bg-emerald-400' : x.id === step ? 'bg-amber-300' : 'bg-amber-50/25'}`} />
          ))}
        </div>
      </div>
      <div className="mt-1 font-bold">{st.title}</div>
      <div className="opacity-95">{st.text}</div>
      {!compact && <div className="mt-1.5 text-[11px] opacity-70">Tombol lain terkunci sementara. Ikuti urutan langkahnya ya!</div>}
    </div>
  )
}

function GuideBook({ onClose, onRestart, compact }) {
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2" onClick={onClose}>
      <div className={`w-full max-w-[min(34rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 break-words ${compact ? 'text-xs' : 'text-sm'}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-1.5 bg-amber-50 flex items-center justify-between">
          <div className="font-bold text-lg min-w-0 truncate">📘 Buku Panduan Bermain</div>
          <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup panduan">✕</button>
        </div>
        <div className="space-y-2">
          {GUIDE_CHAPTERS.map((c, i) => (
            <section key={c.n} className="rounded-2xl bg-white/80 p-3 shadow-sm">
              <div className="font-bold">{c.ic} Bab {i + 1} · {c.n}</div>
              <ul className="mt-1 list-disc pl-4 space-y-0.5 opacity-90">
                {c.p.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <div className="sticky bottom-0 z-10 -mx-3 -mb-3 mt-2 px-3 pb-3 pt-2 bg-amber-50">
          <button onClick={onRestart} className="w-full py-2 rounded-xl bg-amber-500 text-white font-semibold hover:bg-amber-600 active:scale-95 transition">
            🔁 Ulangi Tutorial Interaktif
          </button>
        </div>
      </div>
    </div>
  )
}

/* ================== HADIAH LOGIN & MISI HARIAN ================== */
function DailyModal({ compact, info, missions, onClaimLogin, onClaimMission, onClaimBonus, onClose }) {
  const M = missions
  const allClaimed = !!M && M.claimed.every(Boolean)
  const lastDone = info.claimedToday ? info.idx : info.idx - 1 // hari terakhir dalam deret yang sudah diambil
  const rewardTxt = (r) => `${r.coins.toLocaleString('id-ID')} 🪙${r.gems ? ` + ${r.gems} 💎` : ''}`
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2" onClick={onClose}>
      <div className={`w-full max-w-[min(34rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 break-words ${compact ? 'text-xs' : 'text-sm'}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-1.5 bg-amber-50 flex items-center justify-between">
          <div className="font-bold text-lg min-w-0 truncate">🎁 Hadiah Harian</div>
          <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup">✕</button>
        </div>

        <section className="rounded-2xl bg-white/80 p-3 shadow-sm">
          <div className="font-bold">📅 Login Harian {info.streak > 0 && <span className="font-normal opacity-70">· beruntun {info.streak} hari</span>}</div>
          <div className="grid grid-cols-7 gap-1 mt-2">
            {LOGIN_REWARDS.map((r, i) => {
              const done = i <= lastDone, now = !info.claimedToday && i === info.idx
              return (
                <div key={i} className={`rounded-xl px-0.5 py-1.5 text-center leading-tight ${done ? 'bg-emerald-100' : now ? 'bg-amber-200 ring-2 ring-amber-500' : 'bg-amber-100/60'}`}>
                  <div className="text-[10px] opacity-70">Hari {i + 1}</div>
                  <div className="font-bold">{done ? '✅' : '🪙'}</div>
                  <div className="text-[10px] font-semibold">{r.coins}</div>
                  {r.gems ? <div className="text-[10px] font-semibold">💎{r.gems}</div> : null}
                </div>
              )
            })}
          </div>
          <button onClick={onClaimLogin} disabled={!info.canClaim}
            className={`mt-2 w-full py-2 rounded-xl font-semibold transition active:scale-95 ${info.canClaim ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
            {info.canClaim ? `Ambil hadiah hari ke-${info.next}: ${rewardTxt(LOGIN_REWARDS[info.idx])}` : 'Sudah diambil hari ini ✓ Kembali besok!'}
          </button>
          <div className="mt-1 text-[11px] opacity-70">Terlewat sehari, deret kembali ke hari 1.</div>
        </section>

        <section className="rounded-2xl bg-white/80 p-3 shadow-sm mt-2">
          <div className="font-bold">🎯 Misi Hari Ini</div>
          {!M ? <div className="mt-1 opacity-70">Menyiapkan misi…</div> : (
            <div className="mt-2 space-y-2">
              {M.list.map((m, i) => {
                const def = MISSION_TYPES[m.type], done = M.prog[i] >= m.goal, got = M.claimed[i]
                return (
                  <div key={i} className="rounded-xl bg-amber-100/60 p-2">
                    <div className="flex items-center gap-2">
                      <div className="text-xl shrink-0">{def.ic}</div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold leading-tight">{def.text(m.goal)}</div>
                        <div className="mt-1 h-2 rounded-full bg-amber-200 overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${done ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.round((M.prog[i] / m.goal) * 100)}%` }} />
                        </div>
                        <div className="text-[10px] opacity-70 mt-0.5">{Math.min(M.prog[i], m.goal).toLocaleString('id-ID')} / {m.goal.toLocaleString('id-ID')}</div>
                      </div>
                      <button onClick={() => onClaimMission(i)} disabled={!done || got}
                        className={`shrink-0 px-2 py-1.5 rounded-lg font-semibold text-[11px] transition active:scale-95 ${got ? 'bg-emerald-100 text-emerald-700' : done ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
                        {got ? '✓' : `+${m.reward.toLocaleString('id-ID')} 🪙`}
                      </button>
                    </div>
                  </div>
                )
              })}
              <button onClick={onClaimBonus} disabled={!allClaimed || M.bonus}
                className={`w-full py-2 rounded-xl font-semibold transition active:scale-95 ${M.bonus ? 'bg-emerald-100 text-emerald-700' : allClaimed ? 'bg-sky-500 text-white hover:bg-sky-600' : 'bg-sky-100 text-sky-900/50 cursor-not-allowed'}`}>
                {M.bonus ? 'Bonus hari ini sudah diambil ✓' : `Ambil ketiga misi untuk bonus +${MISSION_BONUS_COINS} 🪙`}
              </button>
            </div>
          )}
          <div className="mt-1 text-[11px] opacity-70">Misi baru tiap pergantian hari (00:00 waktu perangkat).</div>
        </section>
      </div>
    </div>
  )
}

/* ======================== KOSMETIK (dibeli dengan 💎) ======================== */
function CosmeticsModal({ compact, gems, cos, onBuy, onEquip, onClose }) {
  const [tab, setTab] = useState('balloon')
  const kind = COSMETIC_KINDS.find((k) => k.id === tab)
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2" onClick={onClose}>
      <div className={`w-full max-w-[min(36rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 break-words ${compact ? 'text-xs' : 'text-sm'}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-1.5 bg-amber-50 flex items-center justify-between gap-2">
          <div className="font-bold text-lg min-w-0 truncate">🎨 Kosmetik</div>
          <div className="font-bold text-sky-700 shrink-0">💎 {gems.toLocaleString('id-ID')}</div>
          <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup">✕</button>
        </div>
        <div className="flex gap-1.5 mt-1">
          {COSMETIC_KINDS.map((k) => (
            <button key={k.id} onClick={() => setTab(k.id)}
              className={`flex-1 py-1.5 rounded-xl font-semibold transition active:scale-95 ${tab === k.id ? 'bg-amber-500 text-white' : 'bg-white/80 text-amber-900 hover:bg-amber-100'}`}>
              {k.ic} {k.name}
            </button>
          ))}
        </div>
        <div className="mt-1.5 text-[11px] opacity-70">{kind.hint}. Hanya mengubah tampilan, tidak memengaruhi koin.</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
          {COSMETICS[tab].map((it) => {
            const own = cos.owned[tab].includes(it.id), eq = cos.equipped[tab] === it.id, can = own || gems >= it.price
            return (
              <div key={it.id} className={`rounded-2xl bg-white/80 p-2 shadow-sm ${eq ? 'ring-2 ring-emerald-500' : ''}`}>
                <div className="mx-auto w-14 h-14 rounded-full border border-black/10 shadow-inner" style={{ background: it.css }} />
                <div className="mt-1 text-center font-semibold leading-tight">{it.name}</div>
                <div className="text-center text-[10px] opacity-70 leading-tight min-h-[1.5em]">{it.desc}</div>
                <button onClick={() => (own ? onEquip(tab, it.id) : onBuy(tab, it.id))} disabled={eq || !can}
                  className={`mt-1.5 w-full py-1.5 rounded-xl font-semibold text-[11px] transition active:scale-95 ${eq ? 'bg-emerald-100 text-emerald-700' : !can ? 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed' : own ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-sky-500 text-white hover:bg-sky-600'}`}>
                  {eq ? 'Terpasang ✓' : own ? 'Pasang' : `Beli · ${it.price} 💎`}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export { COMPACT_Q, useMedia, useCompact, RotateOverlay, CLOSE_BTN, MBtn, TUT_CSS, TutorialCard, GuideBook, DailyModal, CosmeticsModal }
