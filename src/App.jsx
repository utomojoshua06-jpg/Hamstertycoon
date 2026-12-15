import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BREEDS_MAX, BREED_CD_MS, BRIDGE_PRICES, BRUSH_COST, BRUSH_GAIN, BUMPERCAR_PRICE, CAGE_CAP_BONUS, CAGE_MAX, CAGE_PRICES, COSMETICS, FERRIS_PRICE, JETCOASTER_PRICE, LOGIN_REWARDS, MAX_SEEDS_PER_CAGE, MED_COST, MISSION_BONUS_COINS, POOP_CLEAN_REWARD, POOP_HYGIENE_CLEAN, POOP_MAX_PER_CAGE, RARITY, SEEDS_PER_SPRINKLE, SPRINKLE_COST, TICK_MS, TRAMPOLINE_PRICE, TUTORIAL_KEY, TUTORIAL_REWARD, TUTORIAL_REWARD_KEY, TUTORIAL_STEPS, WATER_COST, addMissionProgress, applyRideWear, bottleCap, breedBlock, breedFee, capacityFor, cosmeticItem, dayKey, deathCause, drinkEffect, eatEffect, equipCosmetic, isDead, isLegendary, loginStatus, makeHamster, makeMissions, normalizeLogin, pickName, prevDayKey, purchaseCosmetic, rollOffspring, sellValue, serializeHamster, sipCost, sprinkleCost, tickHamster } from './data/gameplay'
import { GEM_SHOP_OPEN, LEGENDARY_TIER, SPECIES50, SPECIES_BY_CODE, STAGE_MS, shiftBornForPause, stageFromBornAt } from './data/species50'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { MAX_LEVEL, RIDES, SAVE_KEY, defaultSave, loadSave, upgradeCost, withRuntime } from './game/economy'
import { preloadModelsFor } from './three/HamsterModel'
import { CLOSE_BTN, CosmeticsModal, DailyModal, GuideBook, MBtn, RotateOverlay, TUT_CSS, TutorialCard, useCompact, useMedia } from './ui/Panels'
import { LOW_GFX, isPhoneLike, lockLandscape, useNeedLandscape } from './core/device'
import { CLOCK, gameNow, rnd, setClockSpeed } from './core/util'
import { FOCUS_ALL_DIST, FOCUS_ONE_DIST, HOUR_STATE, Scene, clockHour, nightFactor } from './three/Scene'
import { BC, FW, JC, bumpInit } from './game/hamsterAI'
import { LAYOUT_REFUND, layoutResetAll, BRIDGES, CAGE_D, CAGE_NAMES, CAGE_POS, CAGE_W, EDITSTATE, LAYOUT, TRP_TWIN_LV, TUN_CONN_PRICE, TUN_DOCK_PRICE, TUN_DROP_PRICE, TUN_EXT_MOD, TUN_PRESETS, WALL_SIDE, armOf, bridgesOpen, cageAt, cageCenter, freeSpot, layoutProblems, neighborsOf, presetPrice, removeTunnelExt, saveLayoutNow, spawnSpot, syncOpenBridges, syncTrampoline, tryAddTunnelExt, tryApplyPreset, tryAutoConnectTunnel, tryConnectTunnel, tryDockTunnel, tryDropTunnel, tunnelExtPrice, tunnelValue } from './game/layout'
import { DEV_ALLOWED, DEV_CODE, DEV_URL, DevPanel } from './ui/DevPanel'
import { audio, chirp, coinSfx, initAudio, splash } from './core/audio'
import { BreedModal, Btn, ProfileCard, hhmm, phaseOf } from './ui/Hud'
import { LayoutPanel, TunnelStudio } from './ui/LayoutPanel'
import { BrushModal } from './ui/BrushModal'
import { SpeciesBook } from './ui/SpeciesBook'
import { AchievementsModal } from './ui/Achievements'
import { CatchGame, OfflineModal } from './ui/Interact'
import { COLLECTION_SETS, setProgress } from './data/achievements'
import { PET_CD_MS, PLAY_CD_MS, TREAT_COST, TREAT_CD_MS, bondLevel, cdLeft, mergeOffline, offlineEarnings, petEffect, playCoins, playEffect, treatEffect } from './data/interaction'
import { ACHIEVEMENTS, COLLECTIBLE_TOTAL, addStat, claimableAch, normalizeAch, rewardText } from './data/achievements'

export default function App() {
  const save = useMemo(loadSave, [])
  useState(() => { preloadModelsFor(save.hamsters); return true }) // pramuat (sekali) hanya model spesies yang sudah dimiliki
  const compact = useCompact() // true di HP (portrait/landscape): header ringkas + dock bawah
  const touch = useMedia('(pointer: coarse)') // layar sentuh: banner petunjuk disembunyikan
  const needLandscape = useNeedLandscape() // HP sedang portrait -> overlay + game dijeda
  const pausedRef = useRef(false)
  pausedRef.current = needLandscape
  const world = useRef({
    pos: {}, seeds: [], claimed: new Set(), wheels: [{ occ: null }, { occ: null }, { occ: null }, { occ: null }], cageOf: {}, cageCount: save.cageCount || 1, bridges: save.unlockedBridges, cmd: { stamp: 0, type: '', target: null },
    levels: save.levels, gameNow, night: nightFactor(clockHour()),
    hasFerris: !!save.hasFerris, ferris: { t: 0, slots: Array.from({ length: FW.N }, () => ({ occ: null })) }, // bianglala: waktu putar & gondola
    hasCoaster: !!save.hasCoaster, coaster: { t: 0, slots: Array.from({ length: JC.N }, () => ({ occ: null })) }, // jet coaster: waktu & kereta
    hasBump: !!save.hasBump, bump: bumpInit(), // mobil tabrak: posisi mobil & slot (ditulis oleh bumpStep)
    cos: save.cos, // kosmetik terpasang (dibaca balon di dalam frame loop)
    hasTrampoline: !!save.hasTrampoline, trampolines: Array.from({ length: CAGE_MAX }, () => ({ slots: [{ occ: null, dip: 0 }, { occ: null, dip: 0 }] })), // per kandang: 2 slot matras (Lv. 1–3 hanya slot 0 dipakai); occ = id hamster yang sedang melompat, dip = kedalaman matras (0-1)
    water: [...save.water], drip: [0, 0, 0, 0], // level botol minum per kandang (0-100) & timer tetesan
    ham: Object.fromEntries(save.hamsters.map((h) => [h.id, { ...h, stage: stageFromBornAt(h.bornAt, gameNow()) }])),
  })
  const [coins, setCoins] = useState(save.coins)
  const [gems, setGems] = useState(save.gems) // diamond 💎: TIDAK bisa didapat di dalam game — nanti hanya lewat pembelian (Play Store)
  const [hamsters, setHamsters] = useState(save.hamsters)
  const [seen, setSeen] = useState(save.seen)
  const [levels, setLevels] = useState(save.levels)
  const [hasTrampoline, setHasTrampoline] = useState(!!save.hasTrampoline) // trampolin sudah dibeli (berlaku untuk semua kandang)
  const [hasFerris, setHasFerris] = useState(!!save.hasFerris) // bianglala sudah dibeli (di belakang meja, dipakai semua kandang)
  const [hasCoaster, setHasCoaster] = useState(!!save.hasCoaster) // jet coaster sudah dibeli (di sisi kanan meja, dipakai semua kandang)
  const [hasBump, setHasBump] = useState(!!save.hasBump) // mobil tabrak sudah dibeli (di sisi kiri meja, 6 mobil dipakai semua kandang)
  const [cos, setCos] = useState(save.cos) // kosmetik: { owned, equipped } per jenis (balon, lantai); dibeli dengan 💎
  const [cosOpen, setCosOpen] = useState(false)

  // ---- Hadiah login & misi harian (logika murni di gameplay.js) ----
  const [today, setToday] = useState(() => dayKey()) // tanggal lokal; diperbarui otomatis saat lewat tengah malam
  const [login, setLogin] = useState(save.login)
  const [ach, setAch] = useState(() => normalizeAch(save.ach)) // prestasi: penghitung kumulatif + daftar yang sudah diklaim (tidak ikut reset)
  const [achOpen, setAchOpen] = useState(false)
  const [missions, setMissions] = useState(save.missions) // null = belum dibuat untuk hari ini (dibuat oleh efek di bawah)
  const [dailyOpen, setDailyOpen] = useState(false)
  const [cageCount, setCageCount] = useState(save.cageCount || 1) // kandang terbuka (1-4)
  const [unlockedBridges, setUnlockedBridges] = useState(save.unlockedBridges) // ID terowongan penghubung yang sudah dibeli ('0-1', '0-2', '1-3', '2-3')
  const [deaths, setDeaths] = useState(save.deaths) // statistik hamster yang meninggal
  const [focus, setFocus] = useState({ k: (save.cageCount || 1) > 1 ? 'all' : 0, n: 0 }) // target kamera
  const [water, setWater] = useState(save.water) // level air botol minum tiap kandang (0-100)
  const [seedCage, setSeedCage] = useState(0) // kandang target terakhir dipilih (dipakai saat kamera mode "Semua")
  const [epoch, setEpoch] = useState(0) // naik saat reset progres agar semua <Hamster> dibuat ulang
  const maxHam = capacityFor(cageCount)
  // Kandang aktif untuk Sebar Kuaci: kandang yang difokuskan kamera (1-4); mode "Semua" memakai kandang terakhir dipilih
  const activeCage = typeof focus.k === 'number' && focus.k < cageCount ? focus.k : Math.min(seedCage, cageCount - 1)
  const camInit = useMemo(() => {
    const all = (save.cageCount || 1) > 1
    const t = all ? [0, 1.5, 0] : [CAGE_POS[0][0], 1.5, CAGE_POS[0][1]]
    const d = all ? FOCUS_ALL_DIST : FOCUS_ONE_DIST
    return { target: t, pos: [t[0] + 0.5714 * d, t[1] + 0.3714 * d, t[2] + 0.7429 * d] }
  }, [save])
  const focusCam = (k) => { if (typeof k === 'number') setSeedCage(k); setFocus((f) => ({ k, n: f.n + 1 })) }
  const [shopOpen, setShopOpen] = useState(false)
  const [tunOpen, setTunOpen] = useState(false) // Studio Terowongan
  const [bookOpen, setBookOpen] = useState(false)
  const [breedFor, setBreedFor] = useState(null)
  const [seeds, setSeeds] = useState([])
  const [poops, setPoops] = useState([]) // kotoran di lantai kandang: { id, k, x, z, ry } (koordinat dunia)
  const poopsRef = useRef(poops)
  poopsRef.current = poops
  const poopId = useRef(0)
  const [eaten, setEaten] = useState(save.eaten)
  const [selected, setSelected] = useState(null)
  const [editMode, setEditMode] = useState(false) // Mode Atur Tata Letak Kandang
  const [editSel, setEditSel] = useState(null)     // { k, type: 'slide'|'wheel'|'tunnel'|'bottle'|'trampoline'|'bridge', id? }
  EDITSTATE.on = editMode; EDITSTATE.sel = editSel
  syncOpenBridges(cageCount, unlockedBridges) // validasi layout hanya untuk lubang yang sudah dibeli
  syncTrampoline(hasTrampoline, levels.trampoline || 1); world.current.hasTrampoline = hasTrampoline; world.current.hasFerris = hasFerris; world.current.hasCoaster = hasCoaster; world.current.hasBump = hasBump; world.current.cos = cos // collider & validasi trampolin hanya aktif setelah dibeli; level >= 4 = angka 8
  const [sound, setSound] = useState(true)
  const [labelMode, setLabelMode] = useState(LOW_GFX ? 'selected' : 'all') // 'all' | 'selected' | 'off'
  const [toast, setToast] = useState('')
  const [now, setNow] = useState(gameNow)
  const [hour, setHour] = useState(clockHour)
  // ---- Tutorial terpandu (wajib, berurutan 1→6) & Buku Panduan ----
  const [tutStep, setTutStep] = useState(() => { try { return localStorage.getItem(TUTORIAL_KEY) === '1' ? 0 : 1 } catch (e) { return 1 } }) // 0 = selesai
  const [tutOpened, setTutOpened] = useState(false) // langkah 6: modal toko/upgrade pernah dibuka
  const [guideOpen, setGuideOpen] = useState(false)
  // ---- Panel Developer: hanya muncul dengan ?dev=1 atau setelah mengetik "devmode" ----
  const [devOn, setDevOn] = useState(DEV_URL)
  const [devOpen, setDevOpen] = useState(false)
  const [devSpeed, setDevSpeed] = useState(CLOCK.speed)
  useEffect(() => {
    if (!DEV_ALLOWED) return undefined
    let buf = ''
    const onKey = (e) => {
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (!e.key || e.key.length !== 1) return
      buf = (buf + e.key.toLowerCase()).slice(-DEV_CODE.length)
      if (buf === DEV_CODE) { buf = ''; setDevOn(true); setDevOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const tutRef = useRef(tutStep)
  tutRef.current = tutStep
  const tutNext = useCallback((from) => setTutStep((s) => (s === from ? from + 1 : s)), [])
  const tutOn = (id) => tutStep > 0 && TUTORIAL_STEPS[tutStep - 1].allow.includes(id) // tombol yang sedang disorot
  const tutOff = (id) => tutStep > 0 && !tutOn(id) // tombol yang dikunci sementara
  const [playFor, setPlayFor] = useState(null) // id hamster yang sedang main Tangkap Kuaci (null = tertutup)
  // Pendapatan offline: dihitung sekali saat game dibuka (dari lama game ditutup), juga saat kembali dari tab/aplikasi lain
  const [offline, setOffline] = useState(() => mergeOffline(save.offlinePending || null, offlineEarnings(save.hamsters, save.levels, save.offlineGap)))
  const [brushFor, setBrushFor] = useState(null) // id hamster yang sedang dimandikan di BrushModal (null = tertutup)
  const rr = useRef(0), seedId = useRef(0), stamp = useRef(0), toastT = useRef(null), idc = useRef(save.nextId)
  const nextId = () => 'H' + idc.current++

  // Keadaan hamster + tahap umur (dihitung dari bornAt) untuk render 3D & HUD
  // Objek view di-cache per hamster: hamster yang tidak berubah memakai objek yang sama, jadi <HamsterMemo> tidak ikut render ulang
  const viewCache = useRef(new WeakMap())
  const views = useMemo(() => hamsters.map((h) => {
    const stage = stageFromBornAt(h.bornAt, now)
    const c = viewCache.current.get(h)
    if (c && c.stage === stage) return c
    const v = { ...h, stage }
    viewCache.current.set(h, v)
    return v
  }), [hamsters, now])

  useEffect(() => { world.current.seeds = seeds }, [seeds])
  useEffect(() => { world.current.cageCount = cageCount }, [cageCount])
  useEffect(() => { world.current.bridges = unlockedBridges }, [unlockedBridges])
  useEffect(() => { world.current.levels = levels }, [levels])
  // Cermin keadaan hamster ke dunia 3D (dibaca AI tiap frame tanpa memicu render ulang)
  useEffect(() => { world.current.ham = Object.fromEntries(views.map((v) => [v.id, v])) }, [views])
  useEffect(() => { audio.on = sound }, [sound])

  // Sentuhan pertama di HP: coba layar penuh + kunci landscape (hanya berhasil di browser yang mendukung)
  useEffect(() => {
    if (!isPhoneLike()) return undefined
    const once = () => { lockLandscape(true); window.removeEventListener('pointerup', once) }
    window.addEventListener('pointerup', once)
    return () => window.removeEventListener('pointerup', once)
  }, [])

  // Simpan progres otomatis (v2), dibatasi: data terbaru ditandai "kotor" lalu ditulis paling sering tiap 3 detik,
  // plus langsung saat tab disembunyikan / halaman ditutup (sebelumnya ditulis ulang tiap koin bertambah)
  const saveDirty = useRef(false), saveFn = useRef(null), saveFail = useRef(false)
  useEffect(() => {
    saveFn.current = () => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 2, savedAt: Date.now(), coins: coins + earnBuf.current, gems, levels, hamsters: hamsters.map(serializeHamster), seen, eaten, nextId: idc.current, cageCount, deaths, unlockedBridges, water, hasTrampoline, hasFerris, hasCoaster, hasBump, login, missions, cos, ach, offlinePending: offline,
        }))
        saveFail.current = false
      } catch (e) { // storage penuh/diblokir: beri tahu sekali
        if (!saveFail.current) { saveFail.current = true; say('⚠️ Progres gagal disimpan (memori browser penuh/diblokir). Jangan tutup game dulu.', 5000) }
      }
    }
    saveDirty.current = true
  }, [coins, gems, levels, hamsters, seen, eaten, cageCount, deaths, unlockedBridges, water, hasTrampoline, hasFerris, hasCoaster, hasBump, login, missions, cos, ach, offline])
  useEffect(() => {
    const flush = () => { if (saveDirty.current && saveFn.current) { saveDirty.current = false; saveFn.current() } }
    const iv = setInterval(flush, 3000)
    const onHide = () => { if (document.hidden) flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', flush); window.removeEventListener('beforeunload', flush); flush() }
  }, [])

  // Bekukan umur selama simulasi dijeda (tab tersembunyi atau HP portrait): geser bornAt sebesar lama jeda
  const freezeAt = useRef(null), hiddenAt = useRef(null), hiddenMs = useRef(0) // hanya waktu tab/aplikasi benar-benar tersembunyi yang dihitung offline (bukan HP portrait)
  useEffect(() => {
    const sync = () => {
      const frozen = document.hidden || pausedRef.current
      if (document.hidden && hiddenAt.current == null) hiddenAt.current = Date.now()
      else if (!document.hidden && hiddenAt.current != null) { hiddenMs.current += Date.now() - hiddenAt.current; hiddenAt.current = null }
      if (frozen && freezeAt.current == null) { freezeAt.current = gameNow(); hiddenMs.current = 0 }
      else if (!frozen && freezeAt.current != null) {
        const gap = gameNow() - freezeAt.current
        freezeAt.current = null
        // Kembali dari aplikasi/tab lain: hamster tetap menghasilkan koin selama ditinggal (maks 8 jam)
        const off = offlineEarnings(Object.values(world.current.ham || {}), world.current.levels, hiddenMs.current)
        hiddenMs.current = 0
        if (off) setOffline((o) => mergeOffline(o, off))
        const from = gameNow() - gap
        if (gap > 0) setHamsters((hs) => hs.map((h) => ({ ...h, bornAt: shiftBornForPause(h.bornAt, from, gap) })))
        setNow(gameNow())
      }
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [needLandscape])

  // Detak simulasi: lapar, kotor, risiko sakit, penuaan (umur ikut dibekukan lewat efek di atas saat tab tersembunyi/portrait)
  useEffect(() => {
    const iv = setInterval(() => {
      if (document.hidden || pausedRef.current) return // tab tersembunyi / HP sedang portrait: simulasi dijeda
      const pc = CAGE_POS.map(() => 0) // kotoran yang menumpuk per kandang menurunkan kebersihan hamster di sana
      poopsRef.current.forEach((pp) => { pc[pp.k] = (pc[pp.k] || 0) + 1 })
      setHamsters((hs) => hs.map((h) => tickHamster(
        h, Math.random, TICK_MS * CLOCK.speed, gameNow(),
        (world.current.water[Math.min(h.cageIndex ?? 0, CAGE_MAX - 1)] ?? 100) <= 0, // botol minum kandangnya kosong?
        pc[Math.min(h.cageIndex ?? 0, CAGE_MAX - 1)] || 0,
      )))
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

  // Tata letak tersimpan tidak valid saat dibuka: potongan terowongan yang terpaksa dilepas dikembalikan penuh dalam koin (sekali)
  useEffect(() => {
    const n = LAYOUT_REFUND.coins
    if (!(n > 0)) return
    LAYOUT_REFUND.coins = 0
    setCoins((c) => c + n)
    say(`🚇 Sebagian terowongan tidak muat dan dilepas otomatis. +${n.toLocaleString('id-ID')} 🪙 dikembalikan`, 5000)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Save rusak saat dibuka: beri tahu pemain (salinan rusak disimpan terpisah, tidak ditimpa)
  useEffect(() => {
    if (save.saveNotice === 'restored') say('⚠️ Data save rusak, progres dipulihkan dari cadangan terakhir', 5000)
    else if (save.saveNotice === 'lost') say('⚠️ Data save rusak dan tidak ada cadangan. Salinannya disimpan terpisah, game dimulai baru.', 6000)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // ---- Tutorial: selesai (langkah 6 = buka lalu tutup modal toko/upgrade) + bonus sekali per permainan baru ----
  const finishTutorial = () => {
    setTutStep(0)
    setTutOpened(false)
    try {
      localStorage.setItem(TUTORIAL_KEY, '1')
      if (!localStorage.getItem(TUTORIAL_REWARD_KEY)) {
        localStorage.setItem(TUTORIAL_REWARD_KEY, '1')
        setCoins((c) => c + TUTORIAL_REWARD)
        say(`🎓 Tutorial selesai! Bonus +${TUTORIAL_REWARD} 🪙`, 4500)
        return
      }
    } catch (e) { /* storage diblokir */ }
    say('🎓 Tutorial selesai!', 3000)
  }
  useEffect(() => {
    if (tutStep !== 6) { if (tutOpened) setTutOpened(false); return }
    if (bookOpen || shopOpen) { if (!tutOpened) setTutOpened(true) } else if (tutOpened) finishTutorial()
  }, [tutStep, bookOpen, shopOpen, tutOpened]) // eslint-disable-line react-hooks/exhaustive-deps
  // Di HP, geser dock/menu yang bisa di-scroll agar tombol yang disorot terlihat
  useEffect(() => {
    if (!tutStep) return undefined
    const t = setTimeout(() => {
      try { document.querySelector('button.tut-ring')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) } catch (e) { /* abaikan */ }
    }, 150)
    return () => clearTimeout(t)
  }, [tutStep, selected, compact])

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
      const pool = SPECIES50.filter((sp) => sp.tier === 0 && !sp.breedOnly)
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
    // Update fungsional: jangan menimpa efek makan/minum/wahana yang masuk antara render dan efek ini
    setHamsters((hs) => { const rest = hs.filter((h) => !ids.has(h.id)); return rest.length || next.length === remaining.length ? rest : next })
    if (selected && ids.has(selected)) setSelected(null)
    if (brushFor && ids.has(brushFor)) setBrushFor(null)
    if (playFor && ids.has(playFor)) setPlayFor(null)
    if (breedFor && ids.has(breedFor)) setBreedFor(null)
    say(msg, 5500)
  }, [hamsters]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = (type, label, cage = null) => {
    initAudio()
    const isRide = type === 'slide' || type === 'wheel' || type === 'tunnel' || type === 'trampoline' || type === 'ferris' || type === 'coaster' || type === 'bump'
    if (type === 'trampoline' && !hasTrampoline) return say('Beli Trampolin dulu di 🏪 Upgrade Wahana 🤸')
    if (type === 'ferris' && !hasFerris) return say('Beli Bianglala dulu di 🏪 Upgrade Wahana 🎪')
    if (type === 'coaster' && !hasCoaster) return say('Beli Jet Coaster dulu di 🏪 Upgrade Wahana 🚀')
    if (type === 'bump' && !hasBump) return say('Beli Mobil Tabrak dulu di 🏪 Upgrade Wahana 🚗')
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
    if (isRide) tutNext(5)
    const who = target === 'all' ? (cage != null ? `Hamster di Kandang ${cage + 1}` : 'Semua hamster') : views.find((h) => h.id === target).name
    say(`${who} ${label}`)
  }

  // Kuaci HANYA disebar di satu kandang aktif (`activeCage`), biayanya untuk 1 kandang. Koordinatnya dibatasi di dalam
  // kandang itu, dan hanya hamster di kandang tersebut yang dikerahkan (tidak ada hamster lain yang menyeberang).
  const seedCost = SPRINKLE_COST
  const sprinkle = () => {
    const k = activeCage
    // Batas kuaci aktif per kandang: hanya tambah sebanyak sisa slot (maks MAX_SEEDS_PER_CAGE), koin dipotong sesuai jumlah yang benar-benar ditebar
    const active = seeds.filter((x) => cageAt(x.x, x.z) === k).length
    const room = MAX_SEEDS_PER_CAGE - active
    if (room <= 0) return say(`Kuaci di Kandang ${k + 1} sudah penuh! Tunggu dimakan dulu 🌻`)
    const n = Math.min(SEEDS_PER_SPRINKLE, room)
    const cost = sprinkleCost(n)
    if (coins < cost) return say(`Koin kurang untuk sebar kuaci (butuh ${cost} 🪙)`)
    setCoins((c) => c - cost)
    const C = cageCenter(k)
    const arr = Array.from({ length: n }, () => { const p = freeSpot({ k }); return { id: ++seedId.current, x: C.x + p.x, z: C.z + p.z } }) // tiap kuaci divalidasi: di luar collider, jauh dari dinding, pasti terjangkau
    setSeeds((sd) => [...sd, ...arr])
    send('seeds', `berlari mengejar kuaci 🌻 (${n} butir, −${cost} 🪙)`, k)
    track('sprinkle')
    tutNext(3)
  }
  // Pilih kandang target kuaci (jika kamera sedang fokus ke satu kandang, kamera ikut pindah)
  // ---- Mode Atur Tata Letak Kandang ----
  world.current.edit = editMode // hamster diam selama mode edit (dibaca di useFrame)
  const selectEdit = (sl) => { setEditSel(sl); if (sl && typeof sl.k === 'number') setSeedCage(sl.k) }
  const finishEdit = () => {
    const bad = layoutProblems(cageCount)
    if (bad.length) { // tata letak merah tidak boleh disimpan: hamster bisa terjebak
      const b0 = bad[0], gg = b0.owners[0]
      selectEdit(gg.startsWith('bridge:') ? { k: b0.k, type: 'bridge', id: gg.slice(7) } : { k: b0.k, type: gg })
      return say(`⛔ Kandang ${b0.k + 1}: ${b0.msg}. Geser/putar sampai tidak merah, atau tekan Reset.`, 3800)
    }
    saveLayoutNow(); setEditMode(false); setEditSel(null); say('Tata letak kandang disimpan ✅')
  }
  const toggleEdit = () => {
    if (editMode) return finishEdit()
    initAudio(); setSelected(null); setShopOpen(false); setTunOpen(false)
    const k0 = Math.min(activeCage, cageCount - 1)
    setEditSel({ k: k0, type: 'slide' }); setEditMode(true); focusCam(k0)
  }
  const pickSeedCage = (i) => { setSeedCage(i); if (typeof focus.k === 'number') focusCam(i) }
  // Memilih hamster juga menjadikan kandangnya target kuaci (saat kamera mode "Semua")
  const selectHam = useCallback((id) => {
    setSelected(id)
    const hv = id && world.current.ham[id]
    if (hv) setSeedCage(hv.cageIndex ?? 0)
    if (hv && (hv.cageIndex ?? 0) === 0) tutNext(1) // tutorial langkah 1: profil hamster di Kandang 1 terbuka
  }, [tutNext])

  // Hamster memakan kuaci: kuaci hilang, hunger & happiness hamster yang makan naik
  // (koin sesuai spesies dihitung di <Hamster>: SEED_COIN × rate)
  // ---- Hadiah login & misi harian: pencatatan kejadian, pergantian hari, pengambilan hadiah ----
  const track = useCallback((type, n = 1) => { setMissions((m) => addMissionProgress(m, type, n)); setAch((a) => addStat(a, type, n)) }, []) // kejadian game -> progres misi & prestasi
  const loginInfo = loginStatus(login, today)
  useEffect(() => { // lewat tengah malam: periksa tiap 30 dtk & saat tab aktif lagi (jam diputar mundur diabaikan)
    const tick = () => setToday((t) => { const n = dayKey(); return n > t ? n : t })
    const iv = setInterval(tick, 30000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', tick) }
  }, [])
  useEffect(() => { // misi hari ini belum ada (hari baru / data rusak / reset dev): buat; sasaran dibekukan sesuai kekuatan pemain saat ini
    if (!missions || missions.day < today) setMissions(makeMissions(today, { rateSum: hamsters.reduce((a, h) => a + (h.rate || 1), 0) }))
  }, [today, missions]) // eslint-disable-line react-hooks/exhaustive-deps
  const dailyShown = useRef('')
  useEffect(() => { // buka otomatis sekali per hari bila hadiah login belum diambil (bukan saat tutorial / HP portrait)
    if (tutStep !== 0 || needLandscape || !loginInfo.canClaim || dailyShown.current === today) return
    const t = setTimeout(() => { dailyShown.current = today; setDailyOpen(true) }, 900)
    return () => clearTimeout(t)
  }, [tutStep, needLandscape, loginInfo.canClaim, today])
  const claimLogin = () => {
    if (!loginInfo.canClaim) return
    const r = LOGIN_REWARDS[loginInfo.idx]
    initAudio()
    setCoins((c) => c + r.coins)
    if (r.gems) setGems((g) => g + r.gems)
    setLogin({ last: today, streak: loginInfo.next })
    coinSfx()
    say(`🎁 Hari ke-${loginInfo.next}: +${r.coins.toLocaleString('id-ID')} 🪙${r.gems ? ` +${r.gems} 💎` : ''}`, 2600)
  }
  const claimMission = (i) => {
    const m = missions
    if (!m || m.claimed[i] || m.prog[i] < m.list[i].goal) return
    initAudio()
    setCoins((c) => c + m.list[i].reward)
    setMissions({ ...m, claimed: m.claimed.map((c, j) => c || j === i) })
    coinSfx()
    say(`✅ Misi selesai: +${m.list[i].reward.toLocaleString('id-ID')} 🪙`, 2000)
  }
  const claimBonus = () => {
    const m = missions
    if (!m || m.bonus || !m.claimed.every(Boolean)) return
    initAudio()
    setCoins((c) => c + MISSION_BONUS_COINS)
    setMissions({ ...m, bonus: true })
    coinSfx()
    say(`🎉 Semua misi hari ini selesai! +${MISSION_BONUS_COINS} 🪙`, 2600)
  }
  // ---- Prestasi: konteks progres (keadaan saat ini + penghitung kumulatif), klaim hadiah, dan notifikasi saat terbuka ----
  const achCtx = useMemo(() => ({
    stats: ach.stats, seen: seen.filter((c) => GEM_SHOP_OPEN || ((SPECIES_BY_CODE[c] || {}).tier || 0) < LEGENDARY_TIER).length, total: COLLECTIBLE_TOTAL, hamsters: hamsters.length, cageCount,
    maxLevel: Math.max(...Object.keys(RIDES).filter((k) => k !== 'bottle').map((k) => levels[k] || 1)),
    rides: (hasFerris ? 1 : 0) + (hasCoaster ? 1 : 0) + (hasBump ? 1 : 0),
    legendary: hamsters.filter((h) => ((SPECIES_BY_CODE[h.code] || {}).tier || 0) >= LEGENDARY_TIER).length,
  }), [ach.stats, seen, hamsters, cageCount, levels, hasFerris, hasCoaster, hasBump])
  const achReady = claimableAch(ach, achCtx)
  const achSeen = useRef(null) // id prestasi siap-klaim yang sudah diumumkan (awal: yang sudah siap saat game dibuka, tidak diumumkan)
  useEffect(() => {
    const ids = achReady.map((a) => a.id)
    if (!achSeen.current) { achSeen.current = new Set(ids); return }
    const fresh = achReady.filter((a) => !achSeen.current.has(a.id))
    if (!fresh.length) return
    fresh.forEach((a) => achSeen.current.add(a.id))
    say(`🏆 Prestasi terbuka: ${fresh.map((a) => a.name).join(', ')}! Klaim di 🏆 Prestasi`, 3500)
  }, [achReady.map((a) => a.id).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const claimAch = (id) => {
    const a = ACHIEVEMENTS.find((x) => x.id === id)
    if (!a || ach.claimed.includes(id) || !achReady.some((x) => x.id === id)) return
    initAudio()
    if (a.reward.coins) setCoins((c) => c + a.reward.coins)
    if (a.reward.gems) setGems((g) => g + a.reward.gems)
    setAch((s) => (s.claimed.includes(id) ? s : { ...s, claimed: [...s.claimed, id] }))
    coinSfx()
    say(`🏆 ${a.name}: +${rewardText(a.reward)}`, 2200)
  }
  // ---- Hamsterpedia: klaim hadiah set koleksi lengkap ----
  const claimSet = (id) => {
    const set = COLLECTION_SETS.find((x) => x.id === id)
    if (!set || ach.sets.includes(id) || setProgress(set, seen) < set.codes.length) return
    initAudio()
    if (set.reward.coins) setCoins((c) => c + set.reward.coins)
    if (set.reward.gems) setGems((g) => g + set.reward.gems)
    setAch((a) => (a.sets.includes(id) ? a : { ...a, sets: [...a.sets, id] }))
    coinSfx()
    say(`📚 ${set.name} lengkap! +${rewardText(set.reward)}`, 2600)
  }
  // ---- Pendapatan offline ----
  const claimOffline = () => {
    if (!offline) return
    initAudio()
    setCoins((c) => c + offline.coins)
    coinSfx()
    say(`💤 +${offline.coins.toLocaleString('id-ID')} 🪙 pendapatan selama kamu pergi`, 2400)
    setOffline(null)
  }
  // ---- Interaksi: elus, camilan, mini-game (efek 3D lewat world.current.fx) ----
  const hamFx = (id, emo, hop) => { (world.current.fx ||= {})[id] = { emo, hop } }
  const patchHam = (id, f) => setHamsters((hs) => hs.map((x) => (x.id === id ? { ...x, ...f(x) } : x)))
  const petHam = (h) => {
    if (cdLeft(h, 'petAt', PET_CD_MS) > 0 || h.isSick) return
    initAudio()
    const lv0 = bondLevel(h)
    patchHam(h.id, (x) => petEffect(x))
    hamFx(h.id, lv0 >= 2 ? '💕💕' : '😊', lv0 >= 2)
    bondUp(h, 1)
  }
  const treatHam = (h) => {
    if (cdLeft(h, 'treatAt', TREAT_CD_MS) > 0) return
    if (coins < TREAT_COST) return say(`Koin kurang (butuh ${TREAT_COST} 🪙)`)
    initAudio()
    setCoins((c) => c - TREAT_COST)
    patchHam(h.id, (x) => treatEffect(x))
    hamFx(h.id, '🍪😋', bondLevel(h) >= 2)
    bondUp(h, 3)
  }
  const playHam = (h) => {
    if (cdLeft(h, 'playAt', PLAY_CD_MS) > 0 || h.isSick || h.stage === 'baby') return
    initAudio()
    setSelected(null)
    setPlayFor(h.id)
  }
  const finishPlay = (score) => {
    const h = views.find((x) => x.id === playFor)
    setPlayFor(null)
    if (!h) return
    const c = playCoins(h, score)
    setCoins((v) => v + c)
    patchHam(h.id, (x) => playEffect(x))
    hamFx(h.id, '🎉', true)
    coinSfx()
    say(`🎮 ${h.name} menangkap ${score} kuaci! +${c.toLocaleString('id-ID')} 🪙`, 2400)
    bondUp(h, 5)
  }
  // Notifikasi naik level ikatan
  const bondUp = (h, add) => {
    const before = bondLevel(h), after = bondLevel({ bond: (h.bond || 0) + add })
    if (after > before) setTimeout(() => say(`💞 Ikatan dengan ${h.name} naik ke Lv. ${after}!`, 3000), 300)
  }
  const claimable = (loginInfo.canClaim ? 1 : 0) + (missions
    ? missions.list.filter((m, i) => !missions.claimed[i] && missions.prog[i] >= m.goal).length + (!missions.bonus && missions.claimed.every(Boolean) ? 1 : 0) : 0)

  const onEat = useCallback((sid, hamId) => {
    setSeeds((s) => s.filter((x) => x.id !== sid))
    setEaten((n) => n + 1)
    track('eat')
    setHamsters((hs) => hs.map((h) => (h.id === hamId ? { ...h, ...eatEffect(h) } : h)))
  }, [track])
  // Koin dari hamster dikumpulkan dulu lalu dimasukkan ke state tiap 400 ms (bukan per kejadian): jauh lebih sedikit render ulang
  const earnBuf = useRef(0)
  const flushEarn = useCallback(() => {
    const n = earnBuf.current
    if (!n) return
    earnBuf.current = 0
    setCoins((c) => c + n)
    track('earn', n)
  }, [track])
  useEffect(() => { const iv = setInterval(flushEarn, 400); return () => clearInterval(iv) }, [flushEarn])
  const onEarn = useCallback((n) => { earnBuf.current += n }, [])
  // Selesai main wahana: hamster jadi lebih lapar & kotor (lari di roda juga mengurangi obesitas)
  const onWear = useCallback((id, type) => {
    setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, ...applyRideWear(h, type) } : h)))
    track('ride') // 1 permainan wahana selesai
  }, [track])
  // Hamster buang kotoran di lantai kandangnya (maks POOP_MAX_PER_CAGE per kandang)
  const onPoop = useCallback((hamId, k, x, z) => {
    setPoops((ps) => (ps.filter((p) => p.k === k).length >= POOP_MAX_PER_CAGE ? ps
      : [...ps, { id: ++poopId.current, k, x, z, ry: Math.random() * Math.PI * 2 }]))
  }, [])
  const poopGain = (k, n) => setHamsters((hs) => hs.map((h) => ((h.cageIndex ?? 0) === k ? { ...h, hygiene: Math.min(100, h.hygiene + POOP_HYGIENE_CLEAN * n) } : h)))
  // Klik 1 kotoran 3D: hilang, +koin, kebersihan hamster di kandang itu naik sedikit
  const cleanPoop = (pid) => {
    if (tutRef.current > 0) return say('Ikuti langkah tutorial dulu 📘')
    const p = poopsRef.current.find((x) => x.id === pid)
    if (!p) return
    initAudio()
    setPoops((ps) => ps.filter((x) => x.id !== pid))
    setCoins((c) => c + POOP_CLEAN_REWARD)
    track('poop')
    poopGain(p.k, 1)
    say(`+${POOP_CLEAN_REWARD} 🪙 kotoran dibersihkan 🧹`, 1300)
  }
  // Tombol cepat: sapu semua kotoran di satu kandang
  const cleanCage = (k) => {
    if (tutRef.current > 0) return say('Ikuti langkah tutorial dulu 📘')
    const n = poopsRef.current.filter((x) => x.k === k).length
    if (!n) return
    initAudio()
    setPoops((ps) => ps.filter((x) => x.k !== k))
    setCoins((c) => c + POOP_CLEAN_REWARD * n)
    track('poop', n)
    poopGain(k, n)
    say(`🧹 ${n} kotoran di Kandang ${k + 1} bersih! +${POOP_CLEAN_REWARD * n} 🪙`, 2000)
  }
  // Hamster menyeruput 1 tegukan: air botol kandang itu berkurang, kehausan hamster turun
  const onDrink = useCallback((id, k) => {
    const w = world.current.water
    const left = (w[k] ?? 0) - sipCost(world.current.levels.bottle) // level botol memperkecil air yang terpakai per tegukan
    w[k] = left < 0.01 ? 0 : left
    setWater([...w])
    setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, ...drinkEffect(h) } : h)))
  }, [])
  // Isi ulang botol minum kandang k ke 100% (tombol HUD, kartu profil, atau klik botol 3D)
  const refill = (k) => {
    if (k >= cageCount) return
    if (tutRef.current > 0 && tutRef.current !== 4) return say('Ikuti langkah tutorial dulu 📘')
    if ((world.current.water[k] ?? 0) >= 99) {
      if (tutRef.current === 4) tutNext(4) // stok air sudah penuh: langkah tutorial terpenuhi
      return say(`Botol minum Kandang ${k + 1} masih penuh 💧`)
    }
    if (coins < WATER_COST) return say(`Koin kurang untuk isi air (butuh ${WATER_COST} 🪙)`)
    initAudio()
    setCoins((c) => c - WATER_COST)
    world.current.water[k] = 100
    world.current.drip[k] = 0.6
    setWater([...world.current.water])
    track('refill')
    splash()
    say(`Botol minum Kandang ${k + 1} terisi penuh 💧 (−${WATER_COST} 🪙)`)
    tutNext(4)
  }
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
  const buyTunnelExt = (k, code, arm = 'm') => {
    if (k >= cageCount) return
    const price = tunnelExtPrice(code, ((armOf(LAYOUT.cages[k].tunnel, arm) || {}).ext || []).length)
    if (coins < price) return say(`Koin kurang (butuh ${price.toLocaleString('id-ID')} 🪙)`)
    const r = tryAddTunnelExt(k, code, arm)
    if (!r.ok) return say(r.msg, 3600)
    setCoins((c) => c - price)
    say(`Terowongan Kandang ${k + 1} ${arm === 'b' ? '(cabang) ' : ''}diperpanjang: ${TUN_EXT_MOD[code].label} 🚇`, 2600)
  }
  const buyTunnelConn = (k, bid, arm = 'm') => {
    if (k >= cageCount) return
    if (coins < TUN_CONN_PRICE) return say(`Koin kurang (butuh ${TUN_CONN_PRICE.toLocaleString('id-ID')} 🪙)`)
    const r = tryConnectTunnel(k, bid, arm)
    if (!r.ok) return say(r.msg, 4200)
    setCoins((c) => c - TUN_CONN_PRICE)
    say(`Terowongan Kandang ${k + 1} tersambung ke lubang kaca 🔗`, 2800)
  }
  const buyTunnelAuto = (k, bid, arm = 'm') => {
    if (k >= cageCount) return
    if (coins < TUN_CONN_PRICE) return say(`Koin kurang (butuh ${TUN_CONN_PRICE.toLocaleString('id-ID')} 🪙)`)
    const r = tryAutoConnectTunnel(k, bid, arm)
    if (!r.ok) return say(r.msg, 4800)
    setCoins((c) => c - TUN_CONN_PRICE)
    say(`Terowongan Kandang ${k + 1} ${r.moved ? 'diarahkan & ' : ''}tersambung ke lubang kaca 🧲`, 3000)
  }
  const buyTunnelDrop = (k, arm = 'm') => {
    if (k >= cageCount) return
    if (coins < TUN_DROP_PRICE) return say(`Koin kurang (butuh ${TUN_DROP_PRICE.toLocaleString('id-ID')} 🪙)`)
    const r = tryDropTunnel(k, arm)
    if (!r.ok) return say(r.msg, 4200)
    setCoins((c) => c - TUN_DROP_PRICE)
    say(`Ujung terowongan Kandang ${k + 1} kini menjatuhkan hamster ke Kandang ${r.j + 1} 🪂`, 3200)
  }
  const buyTunnelPreset = (k, id) => {
    if (k >= cageCount) return
    const pr = TUN_PRESETS.find((x) => x.id === id)
    if (!pr) return
    const price = presetPrice(pr), refund = Math.floor(tunnelValue(LAYOUT.cages[k].tunnel) / 2)
    if (coins + refund < price) return say(`Koin kurang (butuh ${(price - refund).toLocaleString('id-ID')} 🪙 setelah pengembalian)`)
    const r = tryApplyPreset(k, id)
    if (!r.ok) return say(r.msg, 4800)
    setCoins((c) => c + refund - price)
    say(`${pr.name} terpasang di Kandang ${k + 1}${r.moved ? ' (posisi disesuaikan)' : ''} 🚇`, 3000)
  }
  const buyTunnelDock = (k, arm = 'm') => {
    if (k >= cageCount) return
    if (coins < TUN_DOCK_PRICE) return say(`Koin kurang (butuh ${TUN_DOCK_PRICE.toLocaleString('id-ID')} 🪙)`)
    const r = tryDockTunnel(k, arm)
    if (!r.ok) return say(r.msg, 4600)
    setCoins((c) => c - TUN_DOCK_PRICE)
    say(`Terowongan Kandang ${k + 1} menempel ke kaca ${WALL_SIDE[r.wall]} Kandang ${r.j + 1} 🧲`, 3200)
  }
  const sellTunnelExt = (k, arm = 'm') => {
    const r = removeTunnelExt(k, arm)
    if (!r) return
    if (r.error) return say(r.error, 3600)
    const back = Math.floor(r.price / 2) // pengembalian 50%
    setCoins((c) => c + back)
    say(`${r.code === 'C' ? 'Sambungan' : r.code === 'X' ? 'Ujung jatuhan' : r.code === 'K' ? 'Tempelan kaca' : 'Potongan'} dilepas, kembali ${back.toLocaleString('id-ID')} 🪙`, 2400)
  }
  const onFun = useCallback((id, n) => {
    setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, happiness: Math.min(100, h.happiness + n) } : h)))
  }, [])

  // Beli trampolin (sekali, 250 🪙): langsung muncul di semua kandang & bisa di-upgrade Lv. 1–5
  const buyTrampoline = () => {
    if (hasTrampoline) return
    if (coins < TRAMPOLINE_PRICE) return say(`Koin kurang (butuh ${TRAMPOLINE_PRICE.toLocaleString('id-ID')} 🪙)`)
    initAudio()
    setCoins((c) => c - TRAMPOLINE_PRICE)
    setHasTrampoline(true)
    coinSfx()
    say('🤸 Trampolin terpasang di semua kandang! Hamster akan melompat sendiri atau suruh lewat tombol 🤸 Lompat Trampolin', 4000)
  }

  const buyCos = (kind, id) => { // kosmetik: beli dengan diamond (konfirmasi karena diamond bernilai uang asli) lalu langsung dipasang
    const it = cosmeticItem(kind, id)
    if (!it || cos.owned[kind].includes(id)) return
    if (gems < it.price) return say(`Diamond kurang (butuh ${it.price.toLocaleString('id-ID')} 💎)`)
    if (!window.confirm(`Beli ${it.name} seharga ${it.price.toLocaleString('id-ID')} 💎?`)) return
    initAudio()
    setGems((g) => g - it.price)
    setCos((c) => purchaseCosmetic(c, kind, id))
    coinSfx()
    say(`🎨 ${it.name} dibeli & dipasang!`, 2200)
  }
  const equipCos = (kind, id) => setCos((c) => equipCosmetic(c, kind, id))

  const buyBump = () => {
    if (hasBump) return
    if (coins < BUMPERCAR_PRICE) return say(`Koin kurang (butuh ${BUMPERCAR_PRICE.toLocaleString('id-ID')} 🪙)`)
    initAudio()
    setCoins((c) => c - BUMPERCAR_PRICE)
    setHasBump(true)
    coinSfx()
    focusCam('bump')
    say('🚗 Mobil Tabrak berdiri di sisi kiri meja kandang! Hanya 6 hamster sekaligus: dijemput balon udara 🎈 atau suruh lewat tombol 🚗 Naik Mobil Tabrak', 4500)
  }

  const buyCoaster = () => {
    if (hasCoaster) return
    if (coins < JETCOASTER_PRICE) return say(`Koin kurang (butuh ${JETCOASTER_PRICE.toLocaleString('id-ID')} 🪙)`)
    initAudio()
    setCoins((c) => c - JETCOASTER_PRICE)
    setHasCoaster(true)
    coinSfx()
    focusCam('coaster')
    say('🚀 Jet Coaster berdiri di sisi kanan meja kandang! Hamster dijemput balon udara 🎈 dan naik sendiri, atau suruh lewat tombol 🚀 Naik Jet Coaster', 4500)
  }

  const buyFerris = () => {
    if (hasFerris) return
    if (coins < FERRIS_PRICE) return say(`Koin kurang (butuh ${FERRIS_PRICE.toLocaleString('id-ID')} 🪙)`)
    initAudio()
    setCoins((c) => c - FERRIS_PRICE)
    setHasFerris(true)
    coinSfx()
    focusCam('ferris')
    say('🎪 Bianglala berdiri di belakang meja kandang! Hamster dijemput balon udara 🎈 dan naik sendiri, atau suruh lewat tombol 🎪 Naik Bianglala', 4500)
  }

  const upgrade = (key) => {
    if (key === 'trampoline' && !hasTrampoline) return
    if (key === 'ferris' && !hasFerris) return
    if (key === 'coaster' && !hasCoaster) return
    if (key === 'bump' && !hasBump) return
    const cost = upgradeCost(key, levels[key])
    if (cost == null || coins < cost) return
    setCoins((c) => c - cost)
    setLevels((l) => ({ ...l, [key]: l[key] + 1 }))
    say(`${RIDES[key].label} naik ke Lv. ${levels[key] + 1} ✨`)
  }

  const patch = (id, fn) => setHamsters((hs) => hs.map((h) => (h.id === id ? { ...h, ...fn(h) } : h)))

  // ---- Modal sikat: koin baru dipotong SETELAH progres di dalam modal mencapai 100% ----
  const brush = (h) => {
    if (tutRef.current > 0 && tutRef.current !== 2) return say('Ikuti langkah tutorial dulu 📘')
    if (h.hygiene >= 99) { tutNext(2); return say(`${h.name} sudah bersih ✨`) }
    if (coins < BRUSH_COST) return say(`Koin kurang (${BRUSH_COST} 🪙)`)
    initAudio()
    setBrushFor(h.id)
  }
  const closeBrush = useCallback(() => { setBrushFor(null); tutNext(2) }, [tutNext])
  const finishBrush = (id) => {
    const h = views.find((v) => v.id === id)
    setBrushFor(null)
    tutNext(2)
    if (!h) return
    if (coins < BRUSH_COST) return say(`Koin kurang (${BRUSH_COST} 🪙)`)
    setCoins((c) => Math.max(0, c - BRUSH_COST))
    patch(id, (x) => ({ hygiene: Math.min(100, x.hygiene + BRUSH_GAIN), happiness: Math.min(100, x.happiness + 3) }))
    track('brush')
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
    if (!window.confirm(`Jual ${h.name} seharga ${v} 🪙?${isLegendary(h) ? '\n(Hamster Legendary dibeli dengan 💎, tetapi dijual hanya dengan koin dalam jumlah kecil.)' : ''}`)) return
    setHamsters((hs) => hs.filter((x) => x.id !== h.id))
    setCoins((c) => c + v)
    setSelected(null)
    say(`${h.name} dijual +${v} 🪙`)
  }

  const adoptSpecies = (sp) => {
    const price = RARITY[sp.tier].price
    if (sp.breedOnly) return say('🧬 Warna langka ini hanya bisa didapat lewat breeding')
    if (hamsters.length >= maxHam) return say(`Kandang penuh (${maxHam}/${maxHam}), jual hamster atau buka kandang baru`)
    if (sp.premium && !GEM_SHOP_OPEN) return say('⏳ Hamster Legendary segera hadir')
    if (sp.premium) {
      // Hamster Legendary: dibayar dengan diamond, dengan konfirmasi agar tidak terbeli tanpa sengaja
      if (gems < sp.gemPrice) return say(`Diamond kurang (butuh ${sp.gemPrice.toLocaleString('id-ID')} 💎)`)
      if (!window.confirm(`Beli ${sp.name} seharga ${sp.gemPrice.toLocaleString('id-ID')} 💎?`)) return
    } else if (coins < price) return say(`Koin kurang (butuh ${price.toLocaleString('id-ID')} 🪙)`)
    initAudio()
    const k = pickAdoptCage()
    const h = {
      ...makeHamster({ id: nextId(), name: pickName(), code: sp.code, bornAt: gameNow() - STAGE_MS.adult - 3600000 }),
      start: spawnSpot(k), yaw: rnd(-3, 3), cageIndex: k, // titik muncul dihitung di kandang tujuan (bukan selalu Kandang 1)
    }
    if (sp.premium) setGems((g) => g - sp.gemPrice)
    else setCoins((c) => c - price)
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
    track('breed') // prestasi breeding
    const sp = SPECIES_BY_CODE[res.code]
    // Bayi lahir di kandang induk A; `start` lokal terhadap kandang itu
    const kA = A.cageIndex ?? 0, cA = cageCenter(kA)
    const pa = world.current.pos[A.id], pb = world.current.pos[B.id]
    const same = kA === (B.cageIndex ?? 0)
    const mid = pa
      ? [THREE.MathUtils.clamp((same && pb ? (pa.x + pb.x) / 2 : pa.x) - cA.x, -CAGE_W / 2 + 0.6, CAGE_W / 2 - 0.6), 0, THREE.MathUtils.clamp((same && pb ? (pa.z + pb.z) / 2 : pa.z) - cA.z, -CAGE_D / 2 + 0.6, CAGE_D / 2 - 0.6)]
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
    if (!window.confirm('Reset semua progres (koin, hamster, kandang, terowongan, level wahana, ensiklopedia)? Diamond 💎 dan kosmetik tidak ikut direset.')) return
    const d = defaultSave()
    beginTutorial(false) // bonus tutorial tidak bisa didapat lagi lewat reset
    setCoins(d.coins)
    setMissions(null) // misi hari ini dibuat ulang sesuai kekuatan baru
    setOffline(null)
    setPlayFor(null)
    setHamsters(d.hamsters.map((h) => withRuntime(h)))
    setCageCount(1)
    setSeedCage(0)
    setUnlockedBridges([])
    for (let i = 0; i < CAGE_MAX; i++) world.current.water[i] = 100
    setWater([...world.current.water])
    setDeaths(0)
    layoutResetAll() // terowongan yang dibeli ikut direset (sebelumnya tertinggal dan bisa dijual lagi untuk koin)
    setEditMode(false); setEditSel(null)
    setEpoch((e) => e + 1)
    world.current.claimed.clear()
    world.current.wheels.forEach((w) => { w.occ = null })
    world.current.trampolines.forEach((t) => t.slots.forEach((s) => { s.occ = null; s.dip = 0 }))
    world.current.ferris.slots.forEach((s) => { s.occ = null })
    world.current.coaster.slots.forEach((s) => { s.occ = null })
    world.current.bump.slots.forEach((s) => { s.occ = null; s.riding = false }) // mobil kembali parkir sendiri
    setHasFerris(false) // bianglala, jet coaster & mobil tabrak juga harus dibeli lagi
    setHasCoaster(false)
    setHasBump(false)
    setHasTrampoline(false) // trampolin harus dibeli lagi setelah reset progres
    focusCam(0)
    setLevels(d.levels)
    setSeen(d.seen)
    setEaten(0)
    setSeeds([])
    setPoops([])
    setSelected(null)
    setBreedFor(null)
    setBrushFor(null)
  }

  // Mulai/ulang tutorial dari langkah 1. `resetAll` (Reset Save) juga menghapus penanda bonus agar bonus bisa didapat lagi
  const beginTutorial = (resetAll = false) => {
    try { localStorage.removeItem(TUTORIAL_KEY); if (resetAll) localStorage.removeItem(TUTORIAL_REWARD_KEY) } catch (e) { /* abaikan */ }
    setGuideOpen(false); setShopOpen(false); setTunOpen(false); setBookOpen(false); setBreedFor(null); setBrushFor(null); setSelected(null)
    setTutOpened(false)
    setTutStep(1)
  }
  // ---- Aksi Panel Developer (tanpa potong koin, tanpa syarat tutorial) ----
  const devTargets = () => (selected && hamsters.some((h) => h.id === selected) ? [selected] : hamsters.map((h) => h.id))
  const devEach = (fn, msg) => {
    const ids = new Set(devTargets())
    if (!ids.size) return say('🛠️ Tidak ada hamster')
    setHamsters((hs) => hs.map((h) => (ids.has(h.id) ? { ...h, ...fn(h) } : h)))
    say(`🛠️ ${msg} (${ids.size} hamster)`, 1600)
  }
  const dev = {
    coins: (n) => { setCoins((c) => c + n); say(`🛠️ +${n.toLocaleString('id-ID')} 🪙`, 1200) },
    gems: (n) => { setGems((g) => g + n); say(`🛠️ +${n.toLocaleString('id-ID')} 💎`, 1200) },
    ferris: () => { setHasFerris(true); focusCam('ferris'); say('🛠️ Bianglala dipasang 🎪', 1600) },
    coaster: () => { setHasCoaster(true); focusCam('coaster'); say('🛠️ Jet Coaster dipasang 🚀', 1600) },
    bump: () => { setHasBump(true); focusCam('bump'); say('🛠️ Mobil Tabrak dipasang 🚗', 1600) },
    dailyNext: () => { setLogin(login.last ? { last: prevDayKey(today), streak: login.streak } : normalizeLogin(null)); setMissions(null); say('🛠️ Hari berikutnya disimulasikan 🎁', 1800) },
    cosAll: () => { setCos((c) => ({ ...c, owned: { balloon: COSMETICS.balloon.map((i) => i.id), floor: COSMETICS.floor.map((i) => i.id) } })); say('🛠️ Semua kosmetik dibuka 🎨', 1600) },
    dailyReset: () => { setLogin(normalizeLogin(null)); setMissions(null); say('🛠️ Login & misi harian direset 🎁', 1600) },
    openAll: () => {
      setCageCount(CAGE_MAX)
      setUnlockedBridges(BRIDGES.map((b) => b.id))
      focusCam('all')
      say(`🛠️ ${CAGE_MAX} kandang & ${BRIDGES.length} terowongan terbuka · kapasitas ${capacityFor(CAGE_MAX)} 🐹`, 2600)
    },
    maxRides: () => { setLevels((l) => ({ ...l, wheel: MAX_LEVEL, slide: MAX_LEVEL, tunnel: MAX_LEVEL, trampoline: MAX_LEVEL, ferris: MAX_LEVEL, coaster: MAX_LEVEL, bump: MAX_LEVEL, bottle: MAX_LEVEL })); say(`🛠️ Semua wahana & botol Lv. ${MAX_LEVEL} ✨`, 1800) },
    restore: () => devEach(() => ({ hunger: 100, happiness: 100, hygiene: 100, thirst: 0, health: 100, isSick: false }), 'Semua bar dipulihkan ❤️'),
    mature: () => devEach(() => ({ bornAt: gameNow() - STAGE_MS.adult - 3600000, cdUntil: 0, breedsLeft: BREEDS_MAX }), 'Dewasa & siap kawin 🎂'),
    obesity: (v) => devEach(() => ({ obesity: v }), v > 0 ? `Obesitas ${v}% 🍔` : 'Langsing 🏃'),
    sick: () => devEach(() => ({ isSick: true }), 'Dibuat sakit 🤢'),
    poop: () => {
      const k = activeCage, C = cageCenter(k)
      const room = POOP_MAX_PER_CAGE - poopsRef.current.filter((p) => p.k === k).length
      if (room <= 0) return say(`🛠️ Kandang ${k + 1} sudah penuh kotoran (${POOP_MAX_PER_CAGE})`)
      const n = Math.min(3, room)
      const arr = Array.from({ length: n }, () => { const p = freeSpot({ k }); return { id: ++poopId.current, k, x: C.x + p.x, z: C.z + p.z, ry: Math.random() * Math.PI * 2 } })
      setPoops((ps) => [...ps, ...arr])
      say(`🛠️ ${n} kotoran muncul di Kandang ${k + 1} 💩`, 1600)
    },
    spawn: (tier) => {
      if (hamsters.length >= maxHam) return say(`🛠️ Kandang penuh (${maxHam}/${maxHam}) · buka kandang baru atau jual hamster`, 3000)
      const pool = SPECIES50.filter((sp) => sp.tier === tier)
      if (!pool.length) return
      const sp = pool[Math.floor(Math.random() * pool.length)], k = activeCage
      const h = {
        ...makeHamster({ id: nextId(), name: pickName(), code: sp.code, bornAt: gameNow() - STAGE_MS.adult - 3600000 }),
        start: spawnSpot(k), yaw: rnd(-3, 3), cageIndex: k,
      }
      setHamsters((hs) => [...hs, h])
      setSeen((sv) => (sv.includes(sp.code) ? sv : [...sv, sp.code]))
      chirp(h.voice)
      say(`🛠️ ${h.name} (${sp.name} · ${RARITY[tier].name}) muncul di Kandang ${k + 1} 🎉`, 2400)
    },
    unlockBook: () => { setSeen(SPECIES50.map((sp) => sp.code)); setBookOpen(true); say(`🛠️ Semua ${SPECIES50.length} varian terbuka di Ensiklopedia 📖`, 2200) },
    skipTutorial: () => {
      setTutStep(0); setTutOpened(false)
      try { localStorage.setItem(TUTORIAL_KEY, '1') } catch (e) { /* storage diblokir */ }
      say('🛠️ Tutorial dilewati', 1500)
    },
    hour: (h) => {
      HOUR_STATE.override = h
      const v = clockHour()
      world.current.night = nightFactor(v)
      setHour(v)
      say(h === null ? '🛠️ Jam kembali mengikuti perangkat 🕒' : `🛠️ Jam diset ${hhmm(h)} ${h >= 6 && h < 19 ? '☀️' : '🌙'}`, 1600)
    },
    speed: (sp) => { setClockSpeed(sp); setDevSpeed(sp); setNow(gameNow()); say(`🛠️ Kecepatan umur ×${sp}`, 1600) },
  }
  const devTargetLabel = (() => { const t = hamsters.find((h) => h.id === selected); return t ? t.name : `Semua (${hamsters.length})` })()

  const sel = views.find((h) => h.id === selected) || null
  const owned = useMemo(() => hamsters.reduce((m, h) => ({ ...m, [h.code]: (m[h.code] || 0) + 1 }), {}), [hamsters])
  const [phIc, phName] = phaseOf(hour)
  const poopHere = poops.filter((p) => p.k === activeCage).length // kotoran di kandang aktif (tombol 🧹)
  const brushH = brushFor ? views.find((v) => v.id === brushFor) : null

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-amber-100">
      <style>{TUT_CSS}</style>
      <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={LOW_GFX ? [1, 1.5] : [1, 2]} frameloop={needLandscape ? 'never' : 'always'} camera={{ position: camInit.pos, fov: 45 }} onPointerMissed={() => { if (tutRef.current !== 2) setSelected(null) }}>
        <Scene world={world} seeds={seeds} poops={poops} hamsters={views} unlockedBridges={unlockedBridges} hasTrampoline={hasTrampoline} hasFerris={hasFerris} hasCoaster={hasCoaster} hasBump={hasBump} cos={cos} trampLevel={levels.trampoline || 1} onEat={onEat} onEarn={onEarn} onFun={onFun} onWear={onWear} onDrink={onDrink} onPoop={onPoop} onCleanPoop={cleanPoop} onRefill={refill}
          selected={selected} onSelect={selectHam} labelMode={tutStep > 0 ? 'all' : labelMode}
          cageCount={cageCount} onCage={onCage} focus={focus} camTarget={camInit.target} epoch={epoch} tutStep={tutStep}
          edit={{ on: editMode, sel: editSel, select: selectEdit }} />
      </Canvas>

      {compact && (
        <div className="absolute top-0 inset-x-0 z-20 flex items-center gap-1 pt-1 pl-[max(0.375rem,env(safe-area-inset-left))] pr-[max(0.375rem,env(safe-area-inset-right))] pointer-events-none">
          <div className="pointer-events-auto shrink-0 flex items-center gap-2 rounded-lg bg-amber-900/85 px-2 py-1 text-[11px] leading-tight text-amber-50 shadow whitespace-nowrap">
            <span className="font-bold text-amber-200">🪙 {coins.toLocaleString('id-ID')}</span>
            <span className="font-bold text-sky-200">💎 {gems.toLocaleString('id-ID')}</span>
            <span>🐹 {hamsters.length}/{maxHam}</span>
            <span>{phIc} {phName}</span>
          </div>
          <div className="pointer-events-auto ml-auto flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <MBtn onClick={() => setBookOpen(true)} title="Ensiklopedia & Toko Hamster" disabled={tutOff('book')} hl={tutOn('book')}>📖 Toko</MBtn>
            <MBtn onClick={() => { setShopOpen((v) => !v); setTunOpen(false) }} title="Upgrade Wahana" disabled={tutOff('upgrade')} hl={tutOn('upgrade')}>🏪 Upgrade</MBtn>
            <MBtn onClick={() => { setTunOpen((v) => !v); setShopOpen(false) }} title="Studio Terowongan: rakitan siap pakai & rakit manual" disabled={tutStep > 0}>🚇 Terowongan</MBtn>
            <MBtn onClick={toggleEdit} title="Atur posisi & rotasi properti kandang" disabled={tutStep > 0}>{editMode ? '✔ Selesai Atur' : '🛠️ Atur Layout'}</MBtn>
            <div className="shrink-0 flex items-center gap-0.5 rounded-lg bg-amber-900/85 px-1 py-0.5 text-[11px] text-amber-50">
              <span>🎥</span>
              {Array.from({ length: cageCount }, (_, i) => (
                <button key={i} onClick={() => focusCam(i)} className="px-1.5 py-0.5 rounded bg-amber-50/20 font-bold" title={`Zoom ke Kandang ${i + 1} (${CAGE_NAMES[i]})`}>{i + 1}</button>
              ))}
              <button onClick={() => focusCam('all')} className="px-1.5 py-0.5 rounded bg-amber-50/20 font-bold">Semua</button>
            </div>
            <MBtn onClick={() => setLabelMode((m) => (m === 'all' ? 'selected' : m === 'selected' ? 'off' : 'all'))} title="Label hamster">
              🏷️ {labelMode === 'all' ? 'Semua' : labelMode === 'selected' ? 'Terpilih' : 'Mati'}
            </MBtn>
            <MBtn onClick={() => setDailyOpen(true)} title="Hadiah & misi harian" disabled={tutStep > 0}>🎁 Harian{claimable > 0 ? ` (${claimable})` : ''}</MBtn>
            <MBtn onClick={() => setAchOpen(true)} title="Prestasi" disabled={tutStep > 0}>🏆{achReady.length > 0 ? ` (${achReady.length})` : ''}</MBtn>
            {GEM_SHOP_OPEN && <MBtn onClick={() => setCosOpen(true)} title="Kosmetik" disabled={tutStep > 0}>🎨 Kosmetik</MBtn>}
            <MBtn onClick={() => setGuideOpen(true)} title="Buku Panduan">📘 Panduan</MBtn>
            <MBtn onClick={() => { initAudio(); setSound((v) => !v) }} title="Suara">{sound ? '🔊' : '🔇'}</MBtn>
            {devOn && <MBtn onClick={() => setDevOpen((v) => !v)} title="Panel Developer">🛠️ Dev</MBtn>}
            <MBtn onClick={() => { if (document.fullscreenElement) document.exitFullscreen?.(); else lockLandscape(true) }} title="Layar penuh">⛶</MBtn>
          </div>
        </div>
      )}

      {!compact && (
      <div className={`absolute z-20 top-0 inset-x-0 ${compact ? 'p-2' : 'p-3'} flex flex-wrap items-center justify-between gap-3 pointer-events-none`}>
        <div className={`pointer-events-auto rounded-2xl bg-amber-900/85 text-amber-50 shadow-lg ${compact ? 'px-3 py-1.5' : 'px-4 py-2'}`}>
          {!compact && <div className="font-bold text-lg leading-tight">Hamster Tycoon 3D Lab</div>}
          <div className="flex items-center gap-3 text-sm">
            <span className="font-bold text-amber-200">🪙 {coins.toLocaleString('id-ID')}</span>
            <span className="font-bold text-sky-200">💎 {gems.toLocaleString('id-ID')}</span>
            <span className="text-xs opacity-80">🐹 {hamsters.length}/{maxHam}</span>
            {!compact && <span className="text-xs opacity-80">Kuaci termakan: {eaten} 🌻</span>}
            {!compact && deaths > 0 && <span className="text-xs opacity-80" title="Hamster yang telah meninggal">🕊️ {deaths}</span>}
            <span className="text-xs opacity-80">{phIc} {phName} {hhmm(hour)}</span>
          </div>
        </div>
        {!compact && (
          <>
        {!editMode && (
        <div className="pointer-events-auto flex flex-wrap gap-2 justify-center">
          <Btn onClick={() => send('slide', 'naik perosotan 🎢')} disabled={tutOff('slide')} hl={tutOn('slide')}>🎢 Suruh Naik Perosotan</Btn>
          <Btn onClick={() => send('wheel', 'lari di roda 🎡')} disabled={tutOff('wheel')} hl={tutOn('wheel')}>🎡 Suruh Lari di Roda</Btn>
          <Btn onClick={() => send('tunnel', 'masuk terowongan 🚇')} disabled={tutOff('tunnel')} hl={tutOn('tunnel')}>🚇 Masuk Terowongan</Btn>
          {hasTrampoline && <Btn onClick={() => send('trampoline', 'melompat di trampolin 🤸')} disabled={tutOff('trampoline')} hl={tutOn('trampoline')}>🤸 Lompat Trampolin</Btn>}
          {hasFerris && <Btn onClick={() => send('ferris', 'naik bianglala 🎪')} disabled={tutStep > 0}>🎪 Naik Bianglala</Btn>}
          {hasCoaster && <Btn onClick={() => send('coaster', 'naik jet coaster 🚀')} disabled={tutStep > 0}>🚀 Naik Jet Coaster</Btn>}
          {hasBump && <Btn onClick={() => send('bump', 'naik mobil tabrak 🚗')} disabled={tutStep > 0}>🚗 Naik Mobil Tabrak</Btn>}
          <Btn onClick={sprinkle} disabled={tutOff('seeds')} hl={tutOn('seeds')}>🌻 Sebar Kuaci · K{activeCage + 1} · {seedCost} 🪙</Btn>
          <Btn onClick={() => refill(activeCage)} disabled={tutOff('water')} hl={tutOn('water')}>💧 Isi Air · K{activeCage + 1} · {WATER_COST} 🪙</Btn>
          {poopHere > 0 && <Btn onClick={() => cleanCage(activeCage)} disabled={tutStep > 0}>🧹 Bersihkan Kotoran · K{activeCage + 1} ({poopHere})</Btn>}
          {cageCount > 1 && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-2xl bg-amber-900/85 text-amber-50 shadow-lg text-xs">
              <span className="font-semibold px-1">🎯 Kandang aktif</span>
              {Array.from({ length: cageCount }, (_, i) => (
                <button key={i} onClick={() => pickSeedCage(i)} title={`Pilih Kandang ${i + 1} (${CAGE_NAMES[i]}) untuk Sebar Kuaci & Isi Air`}
                  className={`px-2 py-0.5 rounded-lg font-bold ${i === activeCage ? 'bg-amber-400 text-amber-950' : 'bg-amber-50/15 hover:bg-amber-50/30'}`}>{i + 1}</button>
              ))}
            </div>
          )}
          {unlockedBridges.length > 0 && <Btn onClick={() => send('switchCage', 'pindah kandang 🚇')} disabled={tutStep > 0}>🔀 Pindah Kandang</Btn>}
        </div>
        )}
        <div className="pointer-events-auto flex flex-wrap gap-2">
          <Btn onClick={() => setBookOpen(true)} disabled={tutOff('book')} hl={tutOn('book')}>📖 Ensiklopedia &amp; Toko Hamster</Btn>
          <Btn onClick={() => { setShopOpen((v) => !v); setTunOpen(false) }} disabled={tutOff('upgrade')} hl={tutOn('upgrade')}>🏪 Upgrade Wahana</Btn>
          <Btn onClick={() => { setTunOpen((v) => !v); setShopOpen(false) }} disabled={tutStep > 0}>🚇 Terowongan</Btn>
          <Btn onClick={toggleEdit} disabled={tutStep > 0}>{editMode ? '✔ Selesai Atur' : '🛠️ Atur Layout'}</Btn>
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
          <Btn onClick={() => setDailyOpen(true)} disabled={tutStep > 0}>🎁 Harian{claimable > 0 ? ` (${claimable})` : ''}</Btn>
          <Btn onClick={() => setAchOpen(true)} disabled={tutStep > 0}>🏆 Prestasi{achReady.length > 0 ? ` (${achReady.length})` : ''}</Btn>
          {GEM_SHOP_OPEN && <Btn onClick={() => setCosOpen(true)} disabled={tutStep > 0}>🎨 Kosmetik</Btn>}
          <Btn onClick={() => setGuideOpen(true)}>📘 Panduan</Btn>
          <Btn onClick={() => { initAudio(); setSound((v) => !v) }}>{sound ? '🔊 Suara' : '🔇 Senyap'}</Btn>
          {devOn && <Btn onClick={() => setDevOpen((v) => !v)}>🛠️ Dev</Btn>}
        </div>
          </>
        )}
      </div>
      )}

      {tunOpen && !editMode && (
        <TunnelStudio compact={compact} cageCount={cageCount} coins={coins} bridges={bridgesOpen(cageCount, unlockedBridges)} onClose={() => setTunOpen(false)}
          handlers={{ preset: buyTunnelPreset, buy: buyTunnelExt, conn: buyTunnelConn, auto: buyTunnelAuto, drop: buyTunnelDrop, dock: buyTunnelDock, sell: sellTunnelExt }} />
      )}

      {shopOpen && (
        <div className={compact ? 'absolute inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/35 p-2' : 'contents'} onClick={compact ? () => setShopOpen(false) : undefined}>
        <div onClick={(e) => e.stopPropagation()}
          className={`overflow-y-auto overflow-x-hidden rounded-3xl bg-amber-50/95 text-amber-950 shadow-2xl backdrop-blur ${compact ? 'w-full max-w-[min(44rem,calc(100vw-1.5rem))] max-h-[90dvh] p-3 text-xs' : 'absolute z-30 right-3 top-24 w-[22rem] max-w-[calc(100vw-1.5rem)] max-h-[70vh] p-4'}`}>
          <div className={`sticky top-0 z-10 flex items-center justify-between bg-amber-50 ${compact ? '-mx-3 -mt-3 px-3 pt-3 pb-1.5 mb-2' : '-mx-4 -mt-4 px-4 pt-4 pb-2 mb-3'}`}>
            <div className={`font-bold ${compact ? 'text-sm' : 'text-lg'}`}>🏪 Upgrade Wahana</div>
            <button onClick={() => setShopOpen(false)} className={CLOSE_BTN} aria-label="Tutup toko">✕</button>
          </div>
          <div className={compact ? 'grid grid-cols-2 gap-2' : 'space-y-5'}>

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

          <section className={compact ? 'col-span-2 grid grid-cols-2 gap-2' : 'space-y-3'}>
            {Object.keys(RIDES).map((key) => {
              if (key === 'trampoline' && !hasTrampoline) { // belum dibeli: kartu pembelian (sekali bayar, terbuka di semua kandang)
                const r = RIDES.trampoline, canBuy = coins >= TRAMPOLINE_PRICE
                return (
                  <div key={key} className="rounded-2xl bg-white/80 p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold">{r.icon} {r.label}</div>
                      <div className="text-sm font-bold">Terkunci 🔒</div>
                    </div>
                    <div className="flex gap-1 my-1.5">
                      {Array.from({ length: MAX_LEVEL }, (_, i) => <span key={i} className="h-2 flex-1 rounded-full bg-amber-200" />)}
                    </div>
                    <div className="text-xs opacity-75 mb-2">Sekali beli, trampolin langsung terpasang di semua kandang. Tiap sesi hamster melompat 3–4 kali: +{r.base} 🪙 × rate hamster per lompatan (Lv. 1), lalu bisa di-upgrade sampai Lv. {MAX_LEVEL}.</div>
                    <button
                      onClick={buyTrampoline}
                      disabled={!canBuy}
                      className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                        canBuy ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
                    >
                      Beli Trampolin — {TRAMPOLINE_PRICE.toLocaleString('id-ID')} 🪙
                    </button>
                  </div>
                )
              }
              if (key === 'bump' && !hasBump) { // belum dibeli: kartu pembelian (sekali bayar, berdiri di sisi kiri meja kandang)
                const r = RIDES.bump, canBuy = coins >= BUMPERCAR_PRICE
                return (
                  <div key={key} className="rounded-2xl bg-white/80 p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold">{r.icon} {r.label}</div>
                      <div className="text-sm font-bold">Terkunci 🔒</div>
                    </div>
                    <div className="flex gap-1 my-1.5">
                      {Array.from({ length: MAX_LEVEL }, (_, i) => <span key={i} className="h-2 flex-1 rounded-full bg-amber-200" />)}
                    </div>
                    <div className="text-xs opacity-75 mb-2">Berdiri di sisi kiri meja kandang. Hanya {BC.N} hamster yang bisa main sekaligus: dijemput balon udara 🎈, naik mobil, saling bertabrakan di arena, lalu diantar pulang: +{r.base} 🪙 × rate hamster per perjalanan (Lv. 1), bisa di-upgrade sampai Lv. {MAX_LEVEL}.</div>
                    <button
                      onClick={buyBump}
                      disabled={!canBuy}
                      className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                        canBuy ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
                    >
                      Beli Mobil Tabrak — {BUMPERCAR_PRICE.toLocaleString('id-ID')} 🪙
                    </button>
                  </div>
                )
              }
              if (key === 'coaster' && !hasCoaster) { // belum dibeli: kartu pembelian (sekali bayar, berdiri di sisi kanan meja kandang)
                const r = RIDES.coaster, canBuy = coins >= JETCOASTER_PRICE
                return (
                  <div key={key} className="rounded-2xl bg-white/80 p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold">{r.icon} {r.label}</div>
                      <div className="text-sm font-bold">Terkunci 🔒</div>
                    </div>
                    <div className="flex gap-1 my-1.5">
                      {Array.from({ length: MAX_LEVEL }, (_, i) => <span key={i} className="h-2 flex-1 rounded-full bg-amber-200" />)}
                    </div>
                    <div className="text-xs opacity-75 mb-2">Berdiri di sisi kanan meja kandang dan dipakai bersama semua kandang. Hamster dijemput balon udara 🎈, naik salah satu dari {JC.N} kereta di lintasan naik-turun, lalu diantar pulang: +{r.base} 🪙 × rate hamster per perjalanan (Lv. 1), bisa di-upgrade sampai Lv. {MAX_LEVEL}.</div>
                    <button
                      onClick={buyCoaster}
                      disabled={!canBuy}
                      className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                        canBuy ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
                    >
                      Beli Jet Coaster — {JETCOASTER_PRICE.toLocaleString('id-ID')} 🪙
                    </button>
                  </div>
                )
              }
              if (key === 'ferris' && !hasFerris) { // belum dibeli: kartu pembelian (sekali bayar, berdiri di belakang meja kandang)
                const r = RIDES.ferris, canBuy = coins >= FERRIS_PRICE
                return (
                  <div key={key} className="rounded-2xl bg-white/80 p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold">{r.icon} {r.label}</div>
                      <div className="text-sm font-bold">Terkunci 🔒</div>
                    </div>
                    <div className="flex gap-1 my-1.5">
                      {Array.from({ length: MAX_LEVEL }, (_, i) => <span key={i} className="h-2 flex-1 rounded-full bg-amber-200" />)}
                    </div>
                    <div className="text-xs opacity-75 mb-2">Berdiri di belakang meja kandang dan dipakai bersama semua kandang. Hamster dijemput balon udara 🎈, naik salah satu dari {FW.N} gondola, lalu diantar pulang: +{r.base} 🪙 × rate hamster per perjalanan (Lv. 1), bisa di-upgrade sampai Lv. {MAX_LEVEL}.</div>
                    <button
                      onClick={buyFerris}
                      disabled={!canBuy}
                      className={`w-full py-1.5 rounded-xl text-sm font-semibold transition active:scale-95 ${
                        canBuy ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-amber-200/70 text-amber-900/50 cursor-not-allowed'}`}
                    >
                      Beli Bianglala — {FERRIS_PRICE.toLocaleString('id-ID')} 🪙
                    </button>
                  </div>
                )
              }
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
                  <div className="text-xs opacity-75 mb-2">
                    {key === 'bottle'
                      ? `Kapasitas ×${bottleCap(lv)} · ±${Math.round(100 / sipCost(lv))} tegukan per isi ulang${lv < MAX_LEVEL ? ` → Lv. ${lv + 1}: ×${bottleCap(lv + 1)}` : ''}`
                      : `+${r.base * lv} 🪙 × rate hamster, ${r.unit}`}
                  </div>
                  {key === 'trampoline' && (
                    <div className={`text-xs mb-2 rounded-lg px-2 py-1 ${lv >= TRP_TWIN_LV ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                      {lv >= TRP_TWIN_LV
                        ? '♾️ Trampolin Kembar Angka 8 aktif: 2 hamster bisa melompat bersamaan.'
                        : `♾️ Lv. ${TRP_TWIN_LV}+ membuka Trampolin Kembar Angka 8 (2 Hamster).`}
                    </div>
                  )}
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
            className={`w-full py-2 rounded-xl bg-white/80 hover:bg-white text-sm font-semibold shadow-sm ${compact ? 'col-span-2' : ''}`}
          >
            🐹 Adopsi hamster baru: buka Ensiklopedia &amp; Toko Hamster
          </button>

          <button onClick={resetProgress} className={`text-xs underline opacity-60 hover:opacity-100 ${compact ? 'col-span-2 text-left' : ''}`}>Reset progres</button>
          </div>
        </div>
        </div>
      )}

      {toast && (
        <div className={`absolute z-40 ${compact ? 'top-10' : 'top-24'} left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-white/90 text-amber-900 text-sm font-semibold shadow-lg pointer-events-none max-w-[calc(100vw-1.5rem)] text-center`}>
          {toast}
        </div>
      )}

      {editMode && <LayoutPanel compact={compact} cageCount={cageCount} unlockedBridges={unlockedBridges} sel={editSel} onSel={selectEdit} onDone={finishEdit} />}

      {compact && !editMode && (
        <div className="absolute bottom-0 inset-x-0 z-20 pl-[max(0.375rem,env(safe-area-inset-left))] pr-[max(0.375rem,env(safe-area-inset-right))] pb-[max(0.25rem,env(safe-area-inset-bottom))] pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-1 overflow-x-auto rounded-xl bg-amber-900/80 p-1 shadow-xl backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <MBtn onClick={sprinkle} disabled={tutOff('seeds')} hl={tutOn('seeds')}>🌻 Sebar Kuaci · K{activeCage + 1} · {seedCost} 🪙</MBtn>
            <MBtn onClick={() => refill(activeCage)} disabled={tutOff('water')} hl={tutOn('water')}>💧 Isi Air · K{activeCage + 1} · {WATER_COST} 🪙</MBtn>
            {poopHere > 0 && <MBtn onClick={() => cleanCage(activeCage)} disabled={tutStep > 0}>🧹 Bersihkan Kotoran ({poopHere})</MBtn>}
            <MBtn onClick={() => send('slide', 'naik perosotan 🎢')} disabled={tutOff('slide')} hl={tutOn('slide')}>🎢 Perosotan</MBtn>
            <MBtn onClick={() => send('wheel', 'lari di roda 🎡')} disabled={tutOff('wheel')} hl={tutOn('wheel')}>🎡 Roda</MBtn>
            <MBtn onClick={() => send('tunnel', 'masuk terowongan 🚇')} disabled={tutOff('tunnel')} hl={tutOn('tunnel')}>🚇 Terowongan</MBtn>
            {hasTrampoline && <MBtn onClick={() => send('trampoline', 'melompat di trampolin 🤸')} disabled={tutOff('trampoline')} hl={tutOn('trampoline')}>🤸 Lompat Trampolin</MBtn>}
            {hasFerris && <MBtn onClick={() => send('ferris', 'naik bianglala 🎪')} disabled={tutStep > 0}>🎪 Bianglala</MBtn>}
            {hasCoaster && <MBtn onClick={() => send('coaster', 'naik jet coaster 🚀')} disabled={tutStep > 0}>🚀 Coaster</MBtn>}
            {hasBump && <MBtn onClick={() => send('bump', 'naik mobil tabrak 🚗')} disabled={tutStep > 0}>🚗 Mobil Tabrak</MBtn>}
            {cageCount > 1 && (
              <div className="shrink-0 flex items-center gap-0.5 rounded-lg bg-amber-50/15 px-1 py-0.5 text-[11px] text-amber-50">
                <span title="Kandang aktif untuk kuaci & air">🎯</span>
                {Array.from({ length: cageCount }, (_, i) => (
                  <button key={i} onClick={() => pickSeedCage(i)}
                    className={`px-1.5 py-0.5 rounded font-bold ${i === activeCage ? 'bg-amber-400 text-amber-950' : 'bg-amber-50/20'}`}>{i + 1}</button>
                ))}
              </div>
            )}
            {unlockedBridges.length > 0 && <MBtn onClick={() => send('switchCage', 'pindah kandang 🚇')} disabled={tutStep > 0}>🔀 Pindah</MBtn>}
          </div>
        </div>
      )}

      {sel && !editMode ? (
        <ProfileCard
          compact={compact} h={sel} now={now} coins={coins} waterPct={water[Math.min(sel.cageIndex ?? 0, CAGE_MAX - 1)] ?? 100}
          onRefill={() => refill(sel.cageIndex ?? 0)}
          tutStep={tutStep}
          onClose={() => {
            if (tutStep === 2) { // langkah 2: kartu hanya boleh ditutup jika hamster sudah bersih
              if (sel.hygiene < 99) return say('Klik 🧼 Bersihkan/Sikat dulu 📘')
              tutNext(2)
            }
            setSelected(null)
          }}
          onBrush={() => brush(sel)}
          onMed={() => medicate(sel)}
          onBreed={() => setBreedFor(sel.id)}
          onSell={() => sellHamster(sel)}
          onPet={() => petHam(sel)} onTreat={() => treatHam(sel)} onPlay={() => playHam(sel)}
        />
      ) : !compact && !touch && tutStep === 0 && !editMode ? (
        <div className="absolute z-20 bottom-3 inset-x-0 flex justify-center pointer-events-none px-3">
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
        <SpeciesBook coins={coins} gems={gems} count={hamsters.length} max={maxHam} seen={seen} owned={owned} onAdopt={adoptSpecies} onClose={() => setBookOpen(false)} compact={compact} sets={ach.sets} onClaimSet={claimSet} />
      )}

      {tutStep > 0 && <TutorialCard step={tutStep} compact={compact} />}
      {guideOpen && <GuideBook compact={compact} onClose={() => setGuideOpen(false)} onRestart={() => beginTutorial(false)} />}
      {cosOpen && <CosmeticsModal compact={compact} gems={gems} cos={cos} onBuy={buyCos} onEquip={equipCos} onClose={() => setCosOpen(false)} />}
      {playFor && views.find((h) => h.id === playFor) && <CatchGame h={views.find((h) => h.id === playFor)} compact={compact} onClose={() => setPlayFor(null)} onFinish={finishPlay} />}
      {offline && !needLandscape && tutStep === 0 && <OfflineModal info={offline} onClaim={claimOffline} />}
      {achOpen && <AchievementsModal compact={compact} ach={ach} ctx={achCtx} onClaim={claimAch} onClose={() => setAchOpen(false)} />}
      {dailyOpen && <DailyModal compact={compact} info={loginInfo} missions={missions} onClaimLogin={claimLogin} onClaimMission={claimMission} onClaimBonus={claimBonus} onClose={() => setDailyOpen(false)} />}

      {devOn && (
        <DevPanel open={devOpen} onToggle={() => setDevOpen((v) => !v)} compact={compact} act={dev}
          info={{ targetLabel: devTargetLabel, activeCage, hour, speed: devSpeed }} />
      )}

      {needLandscape && <RotateOverlay onStart={() => lockLandscape(true)} />}
    </div>
  )
}
