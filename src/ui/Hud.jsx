import { SPECIES_BY_CODE } from '../data/species50'
import { PET_CD_MS, PLAY_CD_MS, TREAT_COST, TREAT_CD_MS, bondAccessory, bondProgress, cdLeft } from '../data/interaction'
import { BREEDS_MAX, BREED_LABEL, BRUSH_COST, MED_COST, RARITY, SEX_INFO, STAGE_INFO, THIRST_WARN, TRAIT_INFO, WATER_COST, breedBlock, breedFee, fmtDur, isBreedReady, isInbred, isObese, sellValue, stageProgress } from '../data/gameplay'
import { useState } from 'react'
import { HamsterPhoto } from './BrushModal'
import { CLOSE_BTN } from './Panels'

/* ================================ HUD =============================== */
const Btn = ({ onClick, children, disabled = false, hl = false }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`px-4 py-2 rounded-2xl font-semibold shadow-lg backdrop-blur active:scale-95 transition ${
      disabled ? 'bg-white/40 text-amber-900/40 cursor-not-allowed' : 'bg-white/85 hover:bg-white text-amber-900'} ${hl ? 'tut-ring' : ''}`}
  >
    {children}
  </button>
)

const ActBtn = ({ onClick, disabled, tone = 'amber', className = '', children }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`px-2 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition active:scale-95 ${className} ${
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
function ProfileCard({ h, now, coins, waterPct = 100, onClose, onBrush, onMed, onBreed, onSell, onRefill, onPet, onTreat, onPlay, compact = false, tutStep = 0 }) {
  const bp = bondProgress(h)
  const tNow = Date.now() // jeda interaksi memakai jam nyata
  const petCd = cdLeft(h, 'petAt', PET_CD_MS, tNow), treatCd = cdLeft(h, 'treatAt', TREAT_CD_MS, tNow), playCd = cdLeft(h, 'playAt', PLAY_CD_MS, tNow)
  const sec = (ms) => (ms > 60000 ? `${Math.ceil(ms / 60000)}m` : `${Math.ceil(ms / 1000)}d`)
  const sp = SPECIES_BY_CODE[h.code]
  const rar = RARITY[sp.tier]
  const tr = TRAIT_INFO[h.trait]
  const prog = stageProgress(h, now)
  const ready = isBreedReady(h, now)
  const cd = Math.max(0, (h.cdUntil || 0) - now)
  const crit = h.health < 30 && h.hunger < 30 && h.hygiene < 30
  const flags = []
  if (h.isSick) flags.push(['🤢', 'Sakit (umur dijeda)'])
  const obese = isObese(h)
  if (obese) flags.push(['🍔', 'Obesitas'])
  if (h.hygiene < 45) flags.push(['💩', 'Kotor'])
  if (h.hunger < 30) flags.push(['🍽️', 'Lapar'])
  if ((h.thirst ?? 0) >= THIRST_WARN) flags.push(['🥵', 'Haus'])
  if (waterPct <= 0) flags.push(['🚱', 'Botol minum kosong'])
  if (h.happiness < 25 && !h.isSick) flags.push(['😢', 'Murung'])
  if (ready) flags.push(['❤️', 'Siap breeding'])
  return (
    <div className={`absolute z-30 overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50/95 text-amber-950 shadow-2xl backdrop-blur ${compact ? 'left-[max(0.5rem,env(safe-area-inset-left))] bottom-11 w-[min(19rem,52vw)] max-h-[calc(100dvh-5.25rem)] p-2.5 space-y-2 text-xs' : 'left-3 bottom-3 w-[21rem] max-w-[calc(100vw-1.5rem)] max-h-[72vh] p-4 space-y-3'}`}>
      <div className={`flex items-start gap-3 sticky top-0 z-10 bg-amber-50 ${compact ? '-mx-2.5 -mt-2.5 px-2.5 pt-2.5 pb-1.5' : '-mx-4 -mt-4 px-4 pt-4 pb-2'}`}>
        {sp.face ? <HamsterPhoto sp={sp} className="w-14 h-14 shrink-0 rounded-xl bg-amber-100" />
          : <span className="w-11 h-11 rounded-full shrink-0 shadow-inner"
            style={{ background: sp.tint, boxShadow: sp.glow > 0 ? `0 0 ${6 + sp.glow * 28}px ${sp.emissive}` : undefined }} />}
        <div className="flex-1 min-w-0">
          <div className={`font-bold leading-tight truncate ${compact ? 'text-base' : 'text-lg'}`}>{h.name} <span title={SEX_INFO[h.sex]?.n}>{SEX_INFO[h.sex]?.ic}</span></div>
          <div className="text-xs opacity-80 truncate">{BREED_LABEL[sp.breed]} · {sp.colorName} · {SEX_INFO[h.sex]?.n}</div>
          <div className="mt-1 flex flex-wrap gap-1.5 items-center">
            <span className="text-[11px] font-bold text-white px-2 py-0.5 rounded-full" style={{ background: rar.color }}>{rar.name}</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-200" title={tr.d}>{tr.ic} {tr.n}</span>
            <span className="text-[11px] opacity-70">Gen {h.generation} · ×{h.rate} · Kandang {(h.cageIndex ?? 0) + 1}</span>
          </div>
        </div>
        <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup kartu">✕</button>
      </div>

      <div className="text-xs space-y-1">
        <div className="flex justify-between">
          <span className="font-semibold">{STAGE_INFO[prog.stage].ic} {STAGE_INFO[prog.stage].n} · umur {fmtDur(prog.age)}</span>
          <span className="opacity-70">{prog.ageless ? '✨ Legendary: tidak menua' : prog.next ? `menuju ${STAGE_INFO[prog.next].n} ${fmtDur(prog.remain)}` : 'tahap akhir'}</span>
        </div>
        <div className="h-1.5 rounded-full bg-amber-200/70 overflow-hidden">
          <div className="h-full bg-emerald-400 transition-all duration-500" style={{ width: `${prog.pct}%` }} />
        </div>
        <div className="opacity-70">{tr.d}</div>
      </div>

      <div className="space-y-1.5">
        <Bar icon="🍽️" label="Kenyang" value={h.hunger} />
        <Bar icon="💧" label="Hidrasi" value={100 - (h.thirst ?? 0)} />
        <Bar icon="😊" label="Senang" value={h.happiness} />
        <Bar icon="🧼" label="Bersih" value={h.hygiene} />
        <Bar icon="❤️" label="Sehat" value={h.health} />
      </div>

      {/* Ikatan & interaksi: elus, camilan, mini-game */}
      <div className="rounded-2xl bg-pink-50 p-2 space-y-1.5">
        <div className="flex justify-between text-xs font-semibold">
          <span>💞 Ikatan Lv. {bp.lv} {bondAccessory(h)}</span>
          <span className="opacity-70">{bp.next ? `${bp.need} poin lagi` : 'Maksimal'}</span>
        </div>
        <div className="h-1.5 rounded-full bg-pink-200/70 overflow-hidden"><div className="h-full bg-pink-400 transition-all" style={{ width: `${bp.pct}%` }} /></div>
        {bp.next && <div className="text-[10px] opacity-70 leading-tight">Lv. {bp.lv + 1}: {bp.next}</div>}
        <div className="grid grid-cols-3 gap-1.5">
          <ActBtn onClick={onPet} disabled={petCd > 0 || h.isSick || tutStep > 0} tone="rose">🤚 {petCd > 0 ? sec(petCd) : 'Elus'}</ActBtn>
          <ActBtn onClick={onTreat} disabled={treatCd > 0 || coins < TREAT_COST || tutStep > 0} tone="rose">🍪 {treatCd > 0 ? sec(treatCd) : `${TREAT_COST}🪙`}</ActBtn>
          <ActBtn onClick={onPlay} disabled={playCd > 0 || h.isSick || h.stage === 'baby' || tutStep > 0} tone="rose">🎮 {playCd > 0 ? sec(playCd) : 'Main'}</ActBtn>
        </div>
      </div>

      {obese && (
        <div className="text-[11px] font-semibold rounded-xl bg-orange-100 text-orange-900 px-2 py-1 leading-snug">
          🍔 Obesitas ({Math.round(h.obesity)}%) — gerak lebih lambat. Ajak lari di roda atau kurangi kuaci agar langsing kembali.
        </div>
      )}

      {(flags.length > 0 || crit) && (
        <div className="flex flex-wrap gap-1.5">
          {flags.map(([ic, t]) => (
            <span key={t} className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white shadow-sm">{ic} {t}</span>
          ))}
          {crit && <span className="text-[11px] font-black text-red-600 animate-pulse">⚠️ Kritis! Beri makan, sikat, dan obati</span>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <ActBtn onClick={onBrush} disabled={coins < BRUSH_COST || (tutStep > 0 && tutStep !== 2)} className={tutStep === 2 ? 'tut-ring' : ''}>🧼 Bersihkan/Sikat · {BRUSH_COST} 🪙</ActBtn>
        <ActBtn onClick={onMed} disabled={!h.isSick || coins < MED_COST || tutStep > 0} tone="green">💊 {h.isSick ? `Beri Obat · ${MED_COST} 🪙` : 'Sehat'}</ActBtn>
        <ActBtn onClick={onBreed} disabled={tutStep > 0} tone="rose">💕 Breeding{ready ? ' ❤️' : ''}</ActBtn>
        <ActBtn onClick={onSell} disabled={tutStep > 0}>💰 Jual +{sellValue(h, now)} 🪙</ActBtn>
        <ActBtn onClick={onRefill} disabled={coins < WATER_COST || (tutStep > 0 && tutStep !== 4)} className={`col-span-2 ${tutStep === 4 ? 'tut-ring' : ''}`}>
          💧 Isi Air Kandang {(h.cageIndex ?? 0) + 1} · {WATER_COST} 🪙 ({Math.round(waterPct)}%)
        </ActBtn>
      </div>

      <div className="text-[11px] opacity-70 leading-snug">
        Jatah kawin {h.breedsLeft}/{BREEDS_MAX}{cd > 0 ? ` · istirahat ${fmtDur(cd)}` : ''}
        {h.parentNames.length ? ` · anak dari ${h.parentNames.join(' & ')}` : ' · generasi pionir'}
        {!compact && <><br />Tombol perintah di atas kini memerintah hamster ini. Klik area kosong untuk melepas.</>}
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
  const others = views.filter((h) => h.id !== aId && h.sex !== A.sex) // hanya lawan jenis
  const block = B ? breedBlock(A, B, { now, coins, count: views.length, max: maxHam }) : 'Pilih pasangan dulu'
  const sp = (h) => SPECIES_BY_CODE[h.code]
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2" onClick={onClose}>
      <div className="w-full max-w-[min(26rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl p-3 space-y-2.5" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-1.5 bg-amber-50 flex items-center justify-between">
          <div className="font-bold text-lg min-w-0 truncate">💕 Breeding</div>
          <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup">✕</button>
        </div>
        <div className="rounded-2xl bg-white/80 p-3 text-sm">
          <div className="text-xs opacity-60">Induk A</div>
          <div className="font-semibold">{TRAIT_INFO[A.trait].ic} {A.name} {SEX_INFO[A.sex]?.ic} · {sp(A).name}</div>
          <div className="text-xs opacity-70">{STAGE_INFO[A.stage].n} · jatah {A.breedsLeft}/{BREEDS_MAX}</div>
        </div>
        <div>
          <div className="text-xs opacity-60 mb-1">Induk B</div>
          <select value={bId} onChange={(e) => setBId(e.target.value)} className="w-full rounded-xl border border-amber-300 bg-white p-2 text-sm">
            <option value="">Pilih pasangan…</option>
            {others.map((h) => (
              <option key={h.id} value={h.id}>
                {TRAIT_INFO[h.trait].ic} {h.name} {SEX_INFO[h.sex]?.ic} · {sp(h).name} · {STAGE_INFO[h.stage].n} · {h.breedsLeft}/{BREEDS_MAX}
              </option>
            ))}
          </select>
        </div>
        {B && (
          <div className="text-sm space-y-1">
            <div>Biaya kawin: <b>{breedFee(A, B).toLocaleString('id-ID')} 🪙</b> (tier tertinggi induk)</div>
            {isInbred(A, B) && <div className="text-amber-700">⚠️ Inbreeding: peluang naik tier turun.</div>}
            <div className={block ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>
              {block || '✅ Siap kawin!'}
            </div>
          </div>
        )}
        <p className="text-[11px] opacity-70 leading-snug">
          Tier anak mengikuti tier induk dan bisa naik maksimal satu tingkat. Warna anak acak dari 5 varian tier itu atau mewarisi warna induk.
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

export { Btn, ActBtn, barColor, Bar, phaseOf, hhmm, ProfileCard, BreedModal }
