import { useState } from 'react'
import { GEM_SHOP_OPEN, LEGENDARY_TIER, SPECIES50, SPECIES_BY_CODE, TIERS, randomVariant, variantsOfTier } from '../data/species50'
import { BREED_LABEL, RARITY } from '../data/gameplay'
import { CLOSE_BTN } from './Panels'
import { HamsterPhoto } from './BrushModal'
import { COLLECTION_SETS, rewardText, setProgress } from '../data/achievements'

/* ------------------- Ensiklopedia & Toko (4 tier; Legendary = 💎) ------------------- */
function SpeciesBook({ coins, gems, count, max, seen, owned, onAdopt, onClose, compact = false, sets = [], onClaimSet = () => {} }) {
  const [tier, setTier] = useState(-1)
  const [view, setView] = useState('shop') // 'shop' = Toko, 'album' = Hamsterpedia (album koleksi)
  const setReady = COLLECTION_SETS.filter((x) => !sets.includes(x.id) && setProgress(x, seen) >= x.codes.length).length
  const list = SPECIES50.filter((s) => tier < 0 || s.tier === tier)
  const full = count >= max
  return (
    <div className="absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2 sm:p-3" onClick={onClose}>
      <div className={`w-full max-w-[min(64rem,calc(100vw-1.5rem))] max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50 text-amber-950 shadow-2xl ${compact ? 'p-3 text-xs' : 'p-4 text-sm'}`} onClick={(e) => e.stopPropagation()}>
        {/* header + filter menempel di atas saat di-scroll, tombol ✕ selalu terlihat */}
        <div className={`sticky top-0 z-10 bg-amber-50 space-y-1.5 ${compact ? '-mx-3 -mt-3 px-3 pt-3 pb-2' : '-mx-4 -mt-4 px-4 pt-4 pb-2'}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className={`font-bold ${compact ? 'text-sm' : 'text-xl'}`}>📖 Ensiklopedia &amp; Toko Hamster</div>
              <div className="opacity-80">
                Ditemukan <b>{seen.length}/{SPECIES50.length}</b> · 🪙 <b>{coins.toLocaleString('id-ID')}</b> · 💎 <b>{gems.toLocaleString('id-ID')}</b> · Kandang {count}/{max}
                {full && <span className="text-red-600 font-semibold"> (penuh, jual hamster dulu)</span>}
              </div>
              <div className="mt-1 h-1.5 w-56 max-w-full rounded-full bg-amber-200/70 overflow-hidden">
                <div className="h-full bg-amber-500" style={{ width: `${(seen.length / SPECIES50.length) * 100}%` }} />
              </div>
            </div>
            <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup">✕</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[['shop', '🛒 Toko'], ['album', `📚 Album${setReady ? ` (${setReady})` : ''}`]].map(([v, l]) => (
              <button key={v} onClick={() => setView(v)}
                className={`px-2.5 py-0.5 rounded-full font-bold transition ${view === v ? 'bg-amber-700 text-white' : 'bg-amber-200 hover:bg-amber-300'}`}>{l}</button>
            ))}
            <span className="w-px bg-amber-300 mx-0.5" />
            {[-1, ...TIERS.keys()].map((t) => (
              <button key={t} onClick={() => setTier(t)}
                className={`px-2.5 py-0.5 rounded-full font-semibold transition ${tier === t ? 'text-white' : 'bg-white/80 hover:bg-white'}`}
                style={tier === t ? { background: t < 0 ? '#b45309' : RARITY[t].color } : undefined}>
                {t < 0 ? 'Semua' : TIERS[t]}
              </button>
            ))}
          </div>
        </div>

        {view === 'album' ? <AlbumView seen={seen} tier={tier} sets={sets} onClaimSet={onClaimSet} compact={compact} /> : (<>
        {/* Adopsi acak: 1 varian di tier itu (yang belum ditemukan lebih mungkin muncul). Legendary tidak ada adopsi acak: dibeli langsung dengan 💎 */}
        <div className={`grid grid-cols-1 sm:grid-cols-3 ${compact ? 'gap-1.5 mt-2' : 'gap-2 mt-3'}`}>
          {TIERS.map((name, t) => {
            if (t >= LEGENDARY_TIER) return null
            const price = RARITY[t].price
            const can = !full && coins >= price
            return (
              <button key={t} onClick={() => onAdopt(randomVariant(t, Math.random, seen))} disabled={!can}
                className={`rounded-xl font-semibold transition active:scale-95 ${compact ? 'py-1 text-xs' : 'py-1.5 text-sm'} ${can ? 'text-white hover:brightness-110' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
                style={can ? { background: RARITY[t].color } : undefined}>
                🎲 {[...new Set(variantsOfTier(t).map((v) => v.short))].join(' / ')} acak · {price.toLocaleString('id-ID')} 🪙
              </button>
            )
          })}
        </div>

        <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 ${compact ? 'gap-2 mt-2' : 'gap-3 mt-3'}`}>
          {list.map((sp) => {
            const rar = RARITY[sp.tier]
            const price = rar.price
            const found = seen.includes(sp.code)
            const soon = sp.premium && !GEM_SHOP_OPEN // toko 💎 belum ada
            const can = !sp.breedOnly && !soon && !full && (sp.premium ? gems >= sp.gemPrice : coins >= price)
            return (
              <div key={sp.code} className={`rounded-2xl bg-white/80 shadow-sm flex flex-col items-center text-center ${compact ? 'p-2 gap-1' : 'p-3 gap-1.5'}`}>
                <div className={`rounded-2xl grid place-items-center bg-gradient-to-b from-amber-100 to-amber-50 ${sp.premium ? 'ring-2 ring-amber-400' : ''} ${compact ? 'w-16 h-16' : 'w-24 h-24'}`}>
                  <HamsterPhoto sp={sp} className={compact ? 'w-14 h-14' : 'w-[5.5rem] h-[5.5rem]'} />
                </div>
                <div className={`font-semibold leading-tight flex items-center ${compact ? 'text-xs min-h-[2rem]' : 'text-sm min-h-[2.2rem]'}`}>{sp.name}</div>
                <span className="text-[10px] font-bold text-white px-2 py-0.5 rounded-full" style={{ background: rar.color }}>{rar.name}</span>
                <div className="text-[10px] opacity-75">{BREED_LABEL[sp.breed]} · ×{rar.rate} · {sp.premium ? `💎${sp.gemPrice.toLocaleString('id-ID')}` : `🪙${price.toLocaleString('id-ID')}`}</div>
                <div className="text-[10px] h-3.5">
                  {owned[sp.code] ? <span className="text-emerald-700 font-semibold">Dimiliki ×{owned[sp.code]}</span>
                    : found ? <span className="opacity-60">✓ Pernah dimiliki</span> : <span className="opacity-40">Belum ditemukan</span>}
                </div>
                <button onClick={() => onAdopt(sp)} disabled={!can}
                  className={`w-full rounded-xl font-semibold transition active:scale-95 ${compact ? 'py-1 text-xs' : 'py-1.5 text-sm'} ${
                    can ? (sp.premium ? 'bg-sky-500 text-white hover:bg-sky-600' : 'bg-amber-500 text-white hover:bg-amber-600') : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
                  {sp.breedOnly ? '🧬 Hanya dari breeding' : soon ? '⏳ Segera hadir' : sp.premium ? `Beli · ${sp.gemPrice.toLocaleString('id-ID')} 💎` : `Adopsi · ${price.toLocaleString('id-ID')} 🪙`}
                </button>
              </div>
            )
          })}
        </div>
        </>)}
        <p className="text-[10px] opacity-70 mt-2">
          Varian baru (selain Legendary) juga bisa didapat lewat 💕 Breeding. Hamster Legendary tidak punya varian warna dan tidak bisa dikawinkan. Adopsi datang sebagai hamster Dewasa dengan kepribadian &amp; jenis kelamin acak.
        </p>
      </div>
    </div>
  )
}

export { SpeciesBook }

/* ------------------- Hamsterpedia: album koleksi per set ------------------- */
// Varian yang sudah ditemukan tampil berwarna; yang belum tampil sebagai siluet. Set lengkap -> klaim hadiah sekali.
function AlbumView({ seen, tier, sets, onClaimSet, compact }) {
  const list = COLLECTION_SETS.filter((x) => tier < 0 || x.tier === tier)
  return (
    <div className={`space-y-2 ${compact ? 'mt-2' : 'mt-3'}`}>
      {list.map((set) => {
        const got = setProgress(set, seen), done = got >= set.codes.length, claimed = sets.includes(set.id)
        return (
          <div key={set.id} className={`rounded-2xl p-2.5 shadow-sm ${claimed ? 'bg-emerald-50/80' : done ? 'bg-amber-100 ring-2 ring-amber-400' : 'bg-white/80'}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold truncate">{set.ic} {set.name} <span className="font-normal opacity-70">{got}/{set.codes.length}</span></div>
                <div className="text-[11px] opacity-70">Hadiah set lengkap: {rewardText(set.reward)}</div>
              </div>
              {claimed ? <span className="shrink-0 text-emerald-700 font-semibold text-[11px]">✅ Diklaim</span> : (
                <button onClick={() => onClaimSet(set.id)} disabled={!done}
                  className={`shrink-0 rounded-xl px-3 py-1.5 font-semibold transition active:scale-95 ${done ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>Klaim</button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {set.codes.map((code) => {
                const sp = SPECIES_BY_CODE[code], has = seen.includes(code)
                return (
                  <div key={code} className="rounded-xl bg-amber-50 p-1 text-center" title={has ? sp.name : 'Belum ditemukan'}>
                    <div className="relative mx-auto w-14 h-14">
                      <HamsterPhoto sp={sp} className="w-full h-full" style={has ? undefined : { filter: 'brightness(0) opacity(0.22)' }} />
                      {!has && <span className="absolute inset-0 grid place-items-center text-lg font-black text-amber-900/40">?</span>}
                    </div>
                    <div className="text-[10px] leading-tight truncate">{has ? sp.colorName : '???'}</div>
                    {sp.breedOnly && <div className="text-[9px] font-bold text-fuchsia-700">🧬 langka</div>}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export { AlbumView }
