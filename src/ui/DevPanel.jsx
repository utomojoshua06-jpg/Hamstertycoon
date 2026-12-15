import { useState } from 'react'
import { RARITY } from '../data/gameplay'
import { hhmm } from './Hud'

/* ===================== PANEL DEVELOPER (tersembunyi) =====================
   Muncul hanya jika URL berisi ?dev=1, atau setelah mengetik "devmode" di keyboard.
   Pemain biasa tidak melihat tombol maupun panelnya sama sekali. */
// Panel Dev HANYA tersedia saat `npm run dev` (import.meta.env.DEV); di build produksi (Netlify) tidak bisa dibuka sama sekali
const DEV_ALLOWED = !!import.meta.env.DEV
const DEV_URL = DEV_ALLOWED && (() => { try { return new URLSearchParams(window.location.search).get('dev') === '1' } catch (e) { return false } })()
const DEV_CODE = 'devmode'

const DevBtn = ({ onClick, children, title, on = false, wide = false, danger = false }) => (
  <button type="button" onClick={onClick} title={title}
    className={`${wide ? 'col-span-2' : ''} rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold leading-tight transition active:scale-95 ${on ? 'bg-amber-400 text-amber-950' : danger ? 'bg-rose-500/30 hover:bg-rose-500/45' : 'bg-amber-50/15 hover:bg-amber-50/30'}`}>
    {children}
  </button>
)
const DevSection = ({ title, children }) => (
  <div className="space-y-1">
    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">{title}</div>
    <div className="grid grid-cols-2 gap-1">{children}</div>
  </div>
)

function DevPanel({ open, onToggle, compact, info, act }) {
  const [tier, setTier] = useState(2) // tier untuk spawn manual (default Rare / Dragon)
  return (
    <>
      {open && (
        <div className={`absolute z-[45] right-[max(0.5rem,env(safe-area-inset-right))] ${compact ? 'top-10 max-h-[calc(100dvh-3rem)]' : 'top-24 max-h-[calc(100dvh-7rem)]'} w-[min(19rem,calc(100vw-1rem))] overflow-y-auto overflow-x-hidden rounded-2xl bg-slate-900/92 p-2.5 text-amber-50 shadow-2xl ring-1 ring-amber-300/30 backdrop-blur space-y-2.5`}>
          <div className="sticky -top-2.5 z-10 -mx-2.5 -mt-2.5 mb-0.5 flex items-center justify-between gap-2 bg-slate-900 px-2.5 py-2">
            <div className="min-w-0">
              <div className="text-sm font-bold">🛠️ Panel Developer</div>
              <div className="truncate text-[10px] opacity-70">Target hamster: <b>{info.targetLabel}</b> · Kandang aktif: <b>K{info.activeCage + 1}</b></div>
            </div>
            <button type="button" onClick={onToggle} aria-label="Tutup" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-amber-50/15 hover:bg-amber-50/30">✕</button>
          </div>

          <DevSection title="Ekonomi &amp; Kandang">
            <DevBtn onClick={() => act.coins(1000)}>+1.000 🪙</DevBtn>
            <DevBtn onClick={() => act.coins(10000)}>+10.000 🪙</DevBtn>
            <DevBtn onClick={() => act.coins(100000)} wide>+100.000 🪙</DevBtn>
            <DevBtn onClick={() => act.gems(100)}>+100 💎</DevBtn>
            <DevBtn onClick={() => act.gems(1000)}>+1.000 💎</DevBtn>
            <DevBtn onClick={act.ferris} wide>🎪 Pasang Bianglala (gratis)</DevBtn>
            <DevBtn onClick={act.coaster} wide>🚀 Pasang Jet Coaster (gratis)</DevBtn>
            <DevBtn onClick={act.bump} wide>🚗 Pasang Mobil Tabrak (gratis)</DevBtn>
            <DevBtn onClick={act.dailyNext}>🎁 Hari berikutnya</DevBtn>
            <DevBtn onClick={act.dailyReset}>🎁 Reset harian</DevBtn>
            <DevBtn onClick={act.cosAll} wide>🎨 Buka semua kosmetik</DevBtn>
            <DevBtn onClick={act.openAll} wide>🏠 Buka Semua 4 Kandang &amp; Terowongan</DevBtn>
            <DevBtn onClick={act.maxRides} wide>🎡 Max Semua Wahana (Lv. 5)</DevBtn>
          </DevSection>

          <DevSection title="Manipulasi Hamster">
            <DevBtn onClick={act.restore} wide>❤️ Pulihkan Semua Bar (100%)</DevBtn>
            <DevBtn onClick={act.mature} wide>🎂 Dewasakan Sekarang</DevBtn>
            <DevBtn onClick={() => act.obesity(100)}>🍔 Tes Obesitas (100%)</DevBtn>
            <DevBtn onClick={() => act.obesity(0)}>🏃 Langsingkan (0%)</DevBtn>
            <DevBtn onClick={act.sick}>🤢 Buat Sakit</DevBtn>
            <DevBtn onClick={act.poop}>💩 Munculkan Kotoran</DevBtn>
          </DevSection>

          <DevSection title="Spawn &amp; Koleksi">
            <DevBtn onClick={() => act.spawn(1)}>🐹 Syrian acak</DevBtn>
            <DevBtn onClick={() => act.spawn(2)}>🐉 Dragon acak</DevBtn>
            <div className="col-span-2 flex gap-1">
              <select value={tier} onChange={(e) => setTier(Number(e.target.value))}
                className="min-w-0 flex-1 rounded-lg bg-amber-50/15 px-1.5 py-1.5 text-[11px] font-semibold text-amber-50 outline-none">
                {RARITY.map((r, i) => <option key={r.name} value={i} className="text-slate-900">{r.name}</option>)}
              </select>
              <DevBtn onClick={() => act.spawn(tier)}>➕ Spawn</DevBtn>
            </div>
            <DevBtn onClick={act.unlockBook} wide>📖 Buka Semua Varian di Ensiklopedia</DevBtn>
            <DevBtn onClick={act.skipTutorial} wide>⏭️ Lewati Tutorial</DevBtn>
          </DevSection>

          <DevSection title={`Kontrol Waktu · jam ${hhmm(info.hour)}`}>
            <DevBtn onClick={() => act.hour(12)}>☀️ Siang 12:00</DevBtn>
            <DevBtn onClick={() => act.hour(22)}>🌙 Malam 22:00</DevBtn>
            <DevBtn onClick={() => act.hour(null)} wide>🕒 Kembali ke jam perangkat</DevBtn>
            <div className="col-span-2 text-[10px] font-semibold opacity-70">Kecepatan umur &amp; jeda kawin</div>
            <div className="col-span-2 grid grid-cols-3 gap-1">
              {[1, 60, 600].map((sp) => <DevBtn key={sp} on={info.speed === sp} onClick={() => act.speed(sp)}>×{sp}</DevBtn>)}
            </div>
          </DevSection>
        </div>
      )}
    </>
  )
}

export { DEV_ALLOWED, DEV_URL, DEV_CODE, DevBtn, DevSection, DevPanel }
