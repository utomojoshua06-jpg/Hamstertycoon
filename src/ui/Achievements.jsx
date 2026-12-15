import { ACHIEVEMENTS, achGoal, achProgress, rewardText } from '../data/achievements'
import { CLOSE_BTN } from './Panels'

/* ============================ MODAL PRESTASI ============================ */
// Daftar prestasi: yang siap diklaim di atas, lalu yang belum selesai (urut progres), lalu yang sudah diklaim.
export function AchievementsModal({ compact, ach, ctx, onClaim, onClose }) {
  const rows = ACHIEVEMENTS.map((a) => {
    const goal = achGoal(a, ctx), prog = achProgress(a, ctx), claimed = ach.claimed.includes(a.id)
    return { a, goal, prog, claimed, ready: !claimed && prog >= goal, pct: goal > 0 ? prog / goal : 1 }
  }).sort((x, y) => (y.ready - x.ready) || (x.claimed - y.claimed) || (y.pct - x.pct))
  const doneN = rows.filter((r) => r.claimed).length
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2" onClick={onClose}>
      <div className={`w-full max-w-[min(36rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 break-words ${compact ? 'text-xs' : 'text-sm'}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-1.5 bg-amber-50 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-lg truncate">🏆 Prestasi</div>
            <div className="opacity-75">Diklaim <b>{doneN}/{ACHIEVEMENTS.length}</b></div>
          </div>
          <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup">✕</button>
        </div>
        <div className="space-y-1.5 mt-1">
          {rows.map(({ a, goal, prog, claimed, ready, pct }) => (
            <div key={a.id} className={`rounded-2xl p-2 shadow-sm flex items-center gap-2 ${claimed ? 'bg-emerald-50/80' : ready ? 'bg-amber-100 ring-2 ring-amber-400' : 'bg-white/80'}`}>
              <div className={`text-2xl w-9 text-center shrink-0 ${claimed || ready ? '' : 'grayscale opacity-60'}`}>{a.ic}</div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold leading-tight">{a.name}</div>
                <div className="text-[11px] opacity-75 leading-tight">{a.desc} · Hadiah {rewardText(a.reward)}</div>
                <div className="mt-1 h-1.5 rounded-full bg-amber-200/70 overflow-hidden">
                  <div className={`h-full ${claimed ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.round(pct * 100)}%` }} />
                </div>
                <div className="text-[10px] opacity-60 mt-0.5">{prog.toLocaleString('id-ID')} / {goal.toLocaleString('id-ID')}</div>
              </div>
              {claimed ? <span className="shrink-0 text-emerald-700 font-semibold text-[11px]">✅ Diklaim</span>
                : (
                  <button onClick={() => onClaim(a.id)} disabled={!ready}
                    className={`shrink-0 rounded-xl px-2.5 py-1.5 font-semibold transition active:scale-95 ${ready ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
                    Klaim
                  </button>
                )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
