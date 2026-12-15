import { useEffect, useRef, useState } from 'react'
import { BRIDGES, LAYOUT, PROP_ICONS, PROP_NAMES, PROP_TYPES, TRAMP, TUN_AIR_Y, TUN_BR_MAX, TUN_CONN_PRICE, TUN_DOCK_PRICE, TUN_DROP_PRICE, TUN_EXT_BONUS, TUN_EXT_CODES, TUN_EXT_MAX, TUN_EXT_MOD, TUN_FLOOR_END_Y, TUN_PRESETS, TUN_RISE, TUN_Y, TUN_Y_MAX, WALL_NAMES, WALL_SIDE, armEndY, armOf, bridgesOpen, dockWhyMsg, hasJunction, isJn, layoutNudge, layoutPlace, layoutProblems, layoutReset, layoutResetCage, layoutRotate, ownerIssues, presetPrice, tunnelDockTarget, tunnelDropTarget, tunnelExtPrice, tunnelJunction, tunnelValue, useLayoutVer } from '../game/layout'
import { CLOSE_BTN } from './Panels'

/* ================================== APP ============================== */
/* ============ PANEL MODE ATUR TATA LETAK (kompak untuk HP landscape) ============ */
const NUDGE_STEP = 0.25
// Tombol yang mengulang aksi selama ditahan (geser presisi tanpa mengetuk berkali-kali)
function HoldBtn({ onStep, children, title, disabled = false, className = '' }) {
  const t = useRef(null), iv = useRef(null)
  const stop = () => { clearTimeout(t.current); clearInterval(iv.current) }
  useEffect(() => stop, [])
  const down = (e) => { e.preventDefault(); stop(); onStep(); t.current = setTimeout(() => { iv.current = setInterval(onStep, 90) }, 380) }
  return (
    <button type="button" title={title} disabled={disabled} onPointerDown={down} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      className={`${className} select-none touch-none ${disabled ? 'opacity-35 cursor-not-allowed' : 'active:scale-90'} transition`}>
      {children}
    </button>
  )
}
function LayoutPanel({ compact, cageCount, unlockedBridges, sel, onSel, onDone }) {
  useLayoutVer()
  const k = sel ? sel.k : 0
  const g = sel ? (sel.type === 'bridge' ? `bridge:${sel.id}` : sel.type) : null
  const mine = sel ? ownerIssues(k, g) : []
  const all = layoutProblems(cageCount)
  const bridges = bridgesOpen(cageCount, unlockedBridges).filter((b) => b.a === k || b.b === k)
  const bt = (on, bad) => `shrink-0 whitespace-nowrap rounded-lg font-semibold shadow ${compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-sm'} ${
    on ? (bad ? 'bg-red-400 text-red-950' : 'bg-emerald-300 text-emerald-950') : bad ? 'bg-red-200 text-red-900' : 'bg-white/90 text-amber-900'}`
  const pad = `shrink-0 rounded-lg bg-amber-50 text-amber-950 font-bold shadow ${compact ? 'w-8 h-7 text-sm' : 'w-10 h-9 text-lg'}`
  const act = `shrink-0 whitespace-nowrap rounded-lg bg-amber-200 text-amber-950 font-semibold shadow active:scale-95 transition ${compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-sm'}`
  const p = sel && sel.type !== 'bridge' ? LAYOUT.cages[k][sel.type] : null
  const br = sel && sel.type === 'bridge' ? BRIDGES.find((b) => b.id === sel.id) : null
  // sumbu geser yang berlaku: botol & lubang hanya bergerak sepanjang dinding/sekat
  const axisX = !sel || (sel.type === 'bottle' ? p.wall === 'back' || p.wall === 'front' : sel.type === 'bridge' ? !!br && br.o === 'v' : true)
  const axisZ = !sel || (sel.type === 'bottle' ? p.wall === 'left' || p.wall === 'right' : sel.type === 'bridge' ? !!br && br.o === 'h' : true)
  const nudge = (dx, dz) => sel && layoutNudge(sel, dx, dz)
  const info = !sel ? 'Ketuk properti di kandang untuk memilih' : sel.type === 'bridge' && br ? `Lubang ${br.a + 1}↔${br.b + 1} · geser ${br.t.toFixed(2)}`
    : sel.type === 'bottle' ? `Dinding ${WALL_NAMES[p.wall]} · geser ${p.s.toFixed(2)} · jarak minum ${p.gap.toFixed(2)}`
      : `X ${p.x.toFixed(2)} · Z ${p.z.toFixed(2)} · ${p.rot * 90}°${sel.type === 'slide' ? (p.flush ? ' · rapat kaca' : '') : ''}`
  const bad = mine.length > 0
  const status = !sel ? info : bad ? `⛔ ${mine[0].msg}${mine.length > 1 ? ` (+${mine.length - 1})` : ''}`
    : all.length ? `⚠️ Properti lain bermasalah: ${all[0].msg} (K${all[0].k + 1})` : '✅ Posisi aman'
  const row = 'flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
  const body = (
    <div className={`pointer-events-auto rounded-xl bg-amber-900/92 text-amber-50 shadow-2xl backdrop-blur w-full ${compact ? 'p-1 space-y-1 max-w-[56rem]' : 'p-2.5 space-y-2 max-w-4xl'}`}>
      <div className={row}>
        {cageCount > 1 && (
          <div className="shrink-0 flex items-center gap-0.5 rounded-lg bg-amber-50/15 px-1 py-0.5 text-[11px]">
            <span>🏠</span>
            {Array.from({ length: cageCount }, (_, i) => (
              <button key={i} onClick={() => onSel({ k: i, type: sel && sel.type !== 'bridge' ? sel.type : 'slide' })}
                className={`px-1.5 py-0.5 rounded font-bold ${i === k ? 'bg-amber-400 text-amber-950' : 'bg-amber-50/20'}`}>{i + 1}</button>
            ))}
          </div>
        )}
        {PROP_TYPES.filter((t) => t !== 'trampoline' || TRAMP.on).map((t) => ( // item trampolin hanya muncul bila sudah dibeli
          <button key={t} onClick={() => onSel({ k, type: t })} className={bt(sel && sel.k === k && sel.type === t, ownerIssues(k, t).length > 0)}>
            {PROP_ICONS[t]} {PROP_NAMES[t].split(' ')[0]}{ownerIssues(k, t).length ? ' ⛔' : ''}
          </button>
        ))}
        {bridges.map((b) => {
          const gg = `bridge:${b.id}`
          return (
            <button key={b.id} onClick={() => onSel({ k, type: 'bridge', id: b.id })} className={bt(sel && sel.type === 'bridge' && sel.id === b.id, ownerIssues(k, gg).length > 0)}>
              🕳️ {b.a + 1}↔{b.b + 1}{ownerIssues(k, gg).length ? ' ⛔' : ''}
            </button>
          )
        })}
      </div>
      <div className={row}>
        <div className="shrink-0 flex items-center gap-0.5">
          <HoldBtn onStep={() => nudge(-NUDGE_STEP, 0)} disabled={!sel || !axisX} title="Geser kiri" className={pad}>◀</HoldBtn>
          <HoldBtn onStep={() => nudge(0, -NUDGE_STEP)} disabled={!sel || !axisZ} title="Geser ke belakang (atas)" className={pad}>▲</HoldBtn>
          <HoldBtn onStep={() => nudge(0, NUDGE_STEP)} disabled={!sel || !axisZ} title="Geser ke depan (bawah)" className={pad}>▼</HoldBtn>
          <HoldBtn onStep={() => nudge(NUDGE_STEP, 0)} disabled={!sel || !axisX} title="Geser kanan" className={pad}>▶</HoldBtn>
        </div>
        <button className={act} disabled={!sel || sel.type === 'bridge' || sel.type === 'trampoline'} onClick={() => sel && layoutRotate(sel)}>
          🔄 {sel && sel.type === 'bottle' ? 'Pindah Dinding 90°' : 'Putar 90°'}
        </button>
        {sel && sel.type === 'slide' && (
          <button className={act} onClick={() => layoutPlace(k, 'slide', { flush: !p.flush })}>🧱 Rapat kaca: {p.flush ? 'ON' : 'OFF'}</button>
        )}
        {sel && sel.type === 'bottle' && (
          <div className="shrink-0 flex items-center gap-0.5 rounded-lg bg-amber-50/15 px-1 py-0.5 text-[11px]" title="Jarak berdiri hamster ke ujung bola pipa (0,18–0,22)">
            <span>💧 {p.gap.toFixed(2)}</span>
            <button className="px-1.5 rounded bg-amber-50/25 font-bold" onClick={() => layoutPlace(k, 'bottle', { gap: p.gap - 0.01 })}>−</button>
            <button className="px-1.5 rounded bg-amber-50/25 font-bold" onClick={() => layoutPlace(k, 'bottle', { gap: p.gap + 0.01 })}>+</button>
          </div>
        )}
        <button className={act} disabled={!sel} onClick={() => sel && layoutReset(sel)}>🔄 Reset Default</button>
        <button className={act} onClick={() => layoutResetCage(k)} title="Kembalikan semua properti & lubang kandang ini ke default">↺ Reset Kandang</button>
        <button className={`${act} !bg-emerald-300 !text-emerald-950 ml-auto`} onClick={onDone}>✔ Selesai</button>
      </div>
      <div className={`px-1 truncate font-semibold ${compact ? 'text-[10.5px]' : 'text-xs'} ${!sel ? 'opacity-80' : bad ? 'text-red-300' : all.length ? 'text-amber-300' : 'text-emerald-300'}`} title={status}>
        {status}{sel && !bad && !all.length ? <span className="opacity-70 font-normal"> · {info}</span> : sel && (bad || all.length) ? <span className="opacity-70 font-normal"> · {info}</span> : null}
      </div>
    </div>
  )
  return compact ? (
    <div className="absolute bottom-0 inset-x-0 z-30 flex justify-center pl-[max(0.375rem,env(safe-area-inset-left))] pr-[max(0.375rem,env(safe-area-inset-right))] pb-[max(0.25rem,env(safe-area-inset-bottom))] pointer-events-none">{body}</div>
  ) : (
    <div className="absolute bottom-3 inset-x-0 z-30 flex justify-center px-3 pointer-events-none">{body}</div>
  )
}

// Toko perpanjangan terowongan lantai: pilih kandang, rakit potongan bebas (lurus / belok / naik / turun), lalu akhiri dengan sambungan lubang kaca atau jatuhan ke kandang sebelah
function TunnelExtShop({ cageCount, coins, bridges, onBuy, onConn, onAuto, onDrop, onDock, onSell }) {
  useLayoutVer()
  const [kSel, setK] = useState(0)
  const [armSel, setArm] = useState('m')
  const k = Math.min(kSel, cageCount - 1)
  const tp = LAYOUT.cages[k].tunnel
  const hasBr = !!tp.br
  const arm = hasBr ? armSel : 'm' // 'm' = jalur utama, 'b' = cabang dari simpangan T
  const A = armOf(tp, arm), ext = A.ext || [], n = ext.length, conn = A.conn, drop = A.drop, dock = A.dock
  const maxN = arm === 'b' ? TUN_BR_MAX : TUN_EXT_MAX
  const locked = n >= maxN || !!conn || !!drop || !!dock
  const mine = bridges.filter((b) => b.a === k || b.b === k)
  const connBr = conn ? BRIDGES.find((b) => b.id === conn) : null
  const lastPrice = conn ? TUN_CONN_PRICE : drop ? TUN_DROP_PRICE : dock ? TUN_DOCK_PRICE : n ? tunnelExtPrice(ext[n - 1], n - 1) : 0
  const endY = armEndY(tp, arm), dt = tunnelDropTarget(k, arm), dk = tunnelDockTarget(k, arm)
  const dockReady = !conn && !drop && !dock && dk.ok && dk.j < cageCount
  const canDock = dockReady && coins >= TUN_DOCK_PRICE
  const dropReady = !conn && !drop && dt.ok && dt.j < cageCount
  const canDrop = dropReady && coins >= TUN_DROP_PRICE
  const endLow = endY <= TUN_FLOOR_END_Y
  const otherConn = armOf(tp, arm === 'b' ? 'm' : 'b')?.conn // lubang yang sudah dipakai lengan satunya
  const codes = TUN_EXT_CODES.filter((c) => !(arm === 'b' && isJn(c)))
  return (
    <section className="rounded-2xl bg-white/80 p-3 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="font-semibold">🧩 Rakit Terowongan Lantai</div>
        <div className="text-sm font-bold">{n}/{maxN}{conn ? ' +🔗' : drop ? ' +🪂' : dock ? ' +🧲' : ''}</div>
      </div>
      <div className="text-xs opacity-75 my-1.5">
        Terowongan dasar lurus &amp; pendek. Sambungkan potongan ke ujungnya sesuka hati (harga naik 25% per potongan): lurus, belok 45°/90°,
        tanjakan naik ({TUN_RISE} unit per potongan, maks. {TUN_Y_MAX}) dan turunan. Setelah lebih tinggi dari dinding kaca, terowongan boleh melintas
        ke kandang tetangga yang sudah terbuka. Bawa pipa naik keluar kandang, belok di udara, turunkan di luar, lalu 🧲 tempelkan ujungnya ke kaca kandang lain di sisi mana pun.
        Pasang ⑂ Simpangan T (3 lubang, cabang kiri atau kanan) supaya hamster bisa memilih jalur; tiap jalur punya ujung sendiri. Setiap potongan yang dilewati menambah koin terowongan +{Math.round(TUN_EXT_BONUS * 100)}%.
      </div>
      {cageCount > 1 && (
        <div className="flex items-center gap-1 mb-1.5 text-xs">
          <span>🏠</span>
          {Array.from({ length: cageCount }, (_, i) => (
            <button key={i} onClick={() => { setK(i); setArm('m') }} className={`px-2 py-0.5 rounded font-bold ${i === k ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-900'}`}>{i + 1}</button>
          ))}
        </div>
      )}
      {hasBr && (
        <div className="grid grid-cols-2 gap-1.5 mb-1.5">
          {[['m', '➡️ Jalur Utama'], ['b', `⑂ Cabang ${tunnelJunction(tp.ext || [])?.side === 'R' ? 'Kanan' : 'Kiri'}`]].map(([id, label]) => (
            <button key={id} onClick={() => setArm(id)} className={`py-1 rounded-xl text-xs font-bold transition active:scale-95 ${arm === id ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`}>{label}</button>
          ))}
        </div>
      )}
      <div className="text-xs mb-1.5 font-semibold">⬍ Ketinggian ujung {arm === 'b' ? 'cabang' : 'utama'}: {endY.toFixed(1)} / {TUN_Y_MAX}{endY > TUN_AIR_Y ? ' (di atas dinding kaca ✓)' : ''}</div>
      <div className="grid grid-cols-2 gap-1.5">
        {codes.map((code) => {
          const m = TUN_EXT_MOD[code], price = tunnelExtPrice(code, n)
          const heightBlock = (code === 'U' && endY >= TUN_Y_MAX - 0.01) || (code === 'D' && endY <= TUN_Y + 0.01)
          const jnBlock = isJn(code) && hasJunction(tp.ext || [])
          const can = !locked && !heightBlock && !jnBlock && coins >= price
          return (
            <button key={code} onClick={() => onBuy(k, code, arm)} disabled={!can}
              className={`py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 ${can ? (isJn(code) ? 'bg-orange-600 text-white hover:bg-orange-700' : 'bg-amber-500 text-white hover:bg-amber-600') : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
              {m.icon} {m.label} — {price.toLocaleString('id-ID')} 🪙
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 space-y-1.5">
        {dock ? (
          <div className="rounded-xl bg-emerald-100 text-emerald-800 text-xs font-semibold text-center py-1.5">
            🧲 Menempel di kaca {WALL_SIDE[dk.wall] || ''} Kandang {dk.j + 1} ✓ (hamster keluar dari lubang di kaca)
          </div>
        ) : !conn && !drop && (
          <>
            <button onClick={() => onDock(k, arm)} disabled={!canDock}
              className={`w-full py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 ${canDock ? 'bg-fuchsia-500 text-white hover:bg-fuchsia-600' : 'bg-fuchsia-200/70 text-fuchsia-900/50 cursor-not-allowed'}`}>
              🧲 Tempel ke Kaca Kandang Lain — {TUN_DOCK_PRICE.toLocaleString('id-ID')} 🪙
            </button>
            {!dockReady && <div className="text-[11px] opacity-70">{dk.ok ? `🧲 Buka Kandang ${dk.j + 1} dulu untuk menempel ke kacanya.` : `🧲 ${dockWhyMsg(dk)}`}</div>}
          </>
        )}
        {drop ? (
          <div className="rounded-xl bg-emerald-100 text-emerald-800 text-xs font-semibold text-center py-1.5">
            🪂 Ujung jatuh ke Kandang {dt.j + 1} ✓ (+koin bonus saat mendarat)
          </div>
        ) : !conn && !dock && (
          <button onClick={() => onDrop(k, arm)} disabled={!canDrop}
            className={`w-full py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 ${canDrop ? 'bg-violet-500 text-white hover:bg-violet-600' : 'bg-violet-200/70 text-violet-900/50 cursor-not-allowed'}`}>
            🪂 Jatuhkan ke Kandang Sebelah — {TUN_DROP_PRICE.toLocaleString('id-ID')} 🪙
          </button>
        )}
        {!conn && !drop && !dock && !dropReady && (
          <div className="text-[11px] opacity-70">
            {endY <= TUN_AIR_Y
              ? `🪂 Jatuhan aktif bila ujung lebih tinggi dari ${TUN_AIR_Y.toFixed(1)} dan tepat di atas kandang tetangga yang terbuka.`
              : dt.ok ? `🪂 Buka Kandang ${dt.j + 1} dulu untuk memasang jatuhan ke sana.` : '🪂 Ujung sudah melewati dinding kaca, tapi belum tepat di atas lantai kandang tetangga: tambah potongan lurus/belok.'}
          </div>
        )}
        {conn && connBr ? (
          <div className="rounded-xl bg-emerald-100 text-emerald-800 text-xs font-semibold text-center py-1.5">
            🔗 Tersambung ke lubang kaca Kandang {connBr.a + 1} ↔ {connBr.b + 1} ✓
          </div>
        ) : !drop && !dock && (mine.length ? mine.map((b) => {
          const can = coins >= TUN_CONN_PRICE && endLow && otherConn !== b.id
          return (
            <div key={b.id} className="grid grid-cols-2 gap-1.5">
              <button onClick={() => onConn(k, b.id, arm)} disabled={!can}
                className={`py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 ${can ? 'bg-sky-500 text-white hover:bg-sky-600' : 'bg-sky-200/70 text-sky-900/50 cursor-not-allowed'}`}>
                🔗 Sambung ke lubang {b.a + 1}↔{b.b + 1} — {TUN_CONN_PRICE} 🪙
              </button>
              <button onClick={() => onAuto(k, b.id, arm)} disabled={!can}
                className={`py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 ${can ? 'bg-teal-500 text-white hover:bg-teal-600' : 'bg-teal-200/70 text-teal-900/50 cursor-not-allowed'}`}>
                🧲 Arahkan &amp; Sambung Otomatis ke Lubang Kaca — {TUN_CONN_PRICE} 🪙
              </button>
            </div>
          )
        }) : (
          <div className="text-xs opacity-70">Beli terowongan penghubung kandang ini dulu untuk menyambungkan ujung terowongan lantai ke lubang kaca (hamster lalu bisa menyeberang lewat terowongan).</div>
        ))}
        {!conn && !drop && !dock && mine.length > 0 && !endLow && (
          <div className="text-[11px] opacity-70">🔗 Sambungan ke lubang kaca butuh ujung terowongan di lantai: pakai ⬇️ Turunan dulu.</div>
        )}
        <button onClick={() => onSell(k, arm)} disabled={!n && !conn && !drop && !dock}
          className={`w-full py-1 rounded-xl text-xs font-semibold transition active:scale-95 ${n || conn || drop || dock ? 'bg-rose-100 text-rose-800 hover:bg-rose-200' : 'bg-rose-100/50 text-rose-800/40 cursor-not-allowed'}`}>
          ✂️ {conn ? 'Lepas sambungan lubang kaca' : drop ? 'Lepas ujung jatuhan' : dock ? 'Lepas tempelan kaca' : 'Lepas potongan terakhir'}{n || conn || drop || dock ? ` (kembali ${Math.floor(lastPrice / 2).toLocaleString('id-ID')} 🪙)` : ''}
        </button>
      </div>
    </section>
  )
}

// Pustaka rakitan siap pakai: pilih kandang, lalu pasang paket terowongan (menggantikan terowongan sekarang, potongan lama dijual setengah harga)
function TunnelPresets({ cageCount, coins, onApply }) {
  useLayoutVer()
  const [kSel, setK] = useState(0)
  const k = Math.min(kSel, cageCount - 1)
  const cur = LAYOUT.cages[k].tunnel, refund = Math.floor(tunnelValue(cur) / 2)
  const exitTxt = (e) => (e === 'drop' ? '🪂 jatuh ke kandang lain' : e === 'dock' ? '🧲 tempel ke kaca kandang lain' : 'ujung terbuka')
  return (
    <section className="rounded-2xl bg-white/80 p-3 shadow-sm">
      <div className="font-semibold">📚 Rakitan Siap Pakai</div>
      <div className="text-xs opacity-75 my-1.5">
        Paket terowongan yang sudah disusun &amp; dihitung muat di kandang. Posisi dan putarannya dicari otomatis. Harga paket 10% lebih murah dari beli per potongan.
        Memasang paket mengganti terowongan sekarang (potongan lama kembali 50%: <b>{refund.toLocaleString('id-ID')} 🪙</b>).
      </div>
      {cageCount > 1 && (
        <div className="flex items-center gap-1 mb-1.5 text-xs">
          <span>🏠</span>
          {Array.from({ length: cageCount }, (_, i) => (
            <button key={i} onClick={() => setK(i)} className={`px-2 py-0.5 rounded font-bold ${i === k ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-900'}`}>{i + 1}</button>
          ))}
        </div>
      )}
      <div className="space-y-1.5">
        {TUN_PRESETS.map((pr) => {
          const price = presetPrice(pr), ex = pr.exits || {}, needNb = !!(ex.main || ex.branch)
          const noNb = needNb && cageCount < 2
          const can = !noNb && coins + refund >= price
          const parts = pr.ext.length + (pr.br ? pr.br.length : 0)
          return (
            <div key={pr.id} className="rounded-xl bg-amber-50 p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-sm">{pr.icon} {pr.name}</div>
                <div className="text-xs font-bold whitespace-nowrap">{price.toLocaleString('id-ID')} 🪙</div>
              </div>
              <div className="text-[11px] opacity-80 my-0.5">{pr.desc}</div>
              <div className="text-[11px] opacity-60 mb-1">
                {parts} potongan{pr.br ? ' · simpangan T' : ''}{ex.main ? ` · utama: ${exitTxt(ex.main)}` : ''}{ex.branch ? ` · cabang: ${exitTxt(ex.branch)}` : ''}
              </div>
              <button onClick={() => onApply(k, pr.id)} disabled={!can}
                className={`w-full py-1 rounded-lg text-xs font-semibold transition active:scale-95 ${can ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}>
                {noNb ? 'Butuh kandang tetangga yang terbuka' : coins + refund < price ? 'Koin kurang' : `Pasang di Kandang ${k + 1}`}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// Studio Terowongan: fitur terpisah dari toko wahana. Tab "Siap Pakai" (preset) dan "Rakit Manual" (potongan satu per satu).
function TunnelStudio({ compact, cageCount, coins, bridges, handlers, onClose }) {
  const [tab, setTab] = useState('preset')
  return (
    <div className={compact ? 'absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2' : 'contents'} onClick={compact ? onClose : undefined}>
      <div onClick={(e) => e.stopPropagation()}
        className={`overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50/95 text-amber-950 shadow-2xl backdrop-blur ${compact ? 'w-full max-w-[min(44rem,calc(100vw-1.5rem))] max-h-[90dvh] p-3 text-xs' : 'absolute z-30 right-3 top-24 w-[22rem] max-w-[calc(100vw-1.5rem)] max-h-[70vh] p-4'}`}>
        <div className={`sticky top-0 z-10 bg-amber-50 ${compact ? '-mx-3 -mt-3 px-3 pt-3 pb-1.5 mb-2' : '-mx-4 -mt-4 px-4 pt-4 pb-2 mb-3'}`}>
          <div className="flex items-center justify-between">
            <div className={`font-bold ${compact ? 'text-sm' : 'text-lg'}`}>🚇 Studio Terowongan</div>
            <button onClick={onClose} className={CLOSE_BTN} aria-label="Tutup studio terowongan">✕</button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            {[['preset', '📚 Siap Pakai'], ['manual', '🧩 Rakit Manual']].map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`py-1 rounded-xl text-xs font-bold transition active:scale-95 ${tab === id ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`}>{label}</button>
            ))}
          </div>
        </div>
        {tab === 'preset'
          ? <TunnelPresets cageCount={cageCount} coins={coins} onApply={handlers.preset} />
          : <TunnelExtShop cageCount={cageCount} coins={coins} bridges={bridges} onBuy={handlers.buy} onConn={handlers.conn} onAuto={handlers.auto} onDrop={handlers.drop} onDock={handlers.dock} onSell={handlers.sell} />}
      </div>
    </div>
  )
}

export { NUDGE_STEP, HoldBtn, LayoutPanel, TunnelExtShop, TunnelPresets, TunnelStudio }
