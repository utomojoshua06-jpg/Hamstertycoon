import React, { Suspense, useEffect, useRef } from 'react'
import { bondAccessory, bondCoinMult } from '../data/interaction'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { OBESITY_SCALE_MAX, STAGE_INFO, TRAMPOLINE_HAPPY, isObese, isThirsty, speedMul, statusIcons, wantsSeeds } from '../data/gameplay'
import { Html } from '@react-three/drei'
import { AGE_SCALE, speciesVisual } from '../data/species50'
import { DER, HR, LAYOUT, TRP, TR_AIR, TR_CYC, TR_H0, TR_HGAIN, TR_IN, TR_OUT, TUN_DROP_MULT, WP_OBST, cageAt, cageCenter, collide, escapeSpot, nearestFree, neighborsOf, obstDist, tunnelBonus, wallDist } from '../game/layout'
import { STUCK_SAMPLE, angDiff, rnd } from '../core/util'
import { FV, FW, SKY, buildPlan, ferryCurve, flightTime, freeFerris, freeTramp, freeWheel, pickTrampSlot, skyOwned, skyPick, trampCapOf, trampRoute, trampSlotFree, wanderPlan } from '../game/hamsterAI'
import { chirp, coinSfx, gulp, initAudio } from '../core/audio'
import { RIDES, SEED_COIN, lvMult } from '../game/economy'
import { FerryBalloon } from './Cage'
import { HamsterModel, ModelBoundary } from './HamsterModel'

function Hamster({ data, world, posRef, onEat, onEarn, onFun, onWear, onDrink, onPoop, selected, onSelect, onCage, labelMode = 'all', tutHl = false }) {
  const showFull = labelMode === 'all' || (labelMode === 'selected' && selected)
  const showMini = labelMode === 'selected' && !selected
  const g = useRef(), emo = useRef(), pop = useRef(), badge = useRef(), bal = useRef()
  const anim = useRef({ speed: 0, slide: false, eat: false, hop: 0, groom: false })
  const S = useRef(null)
  if (!S.current) {
    // Posisi awal (juga dari save lama / titik lahir bayi) dipindah ke titik valid terdekat bila menimpa collider atau menempel dinding
    const sp0 = nearestFree(data.start[0], data.start[2], { obst: HR + 0.05, wall: HR + 0.1, k: data.cageIndex ?? 0 })
    S.current = {
      pos: new THREE.Vector3(sp0.x + cageCenter(data.cageIndex ?? 0).x, data.start[1], sp0.z + cageCenter(data.cageIndex ?? 0).z),
      cage: data.cageIndex ?? 0, yaw: data.yaw, pitch: 0, plan: [], act: null,
      u: 0, t: 0, greet: 0, other: null, cool: rnd(4, 8), stamp: 0, pending: null, emoT: 0, poopT: rnd(30, 60), obK: null,
      lv: LAYOUT.cv[data.cageIndex ?? 0], sleepK: 0, jy: 1, jxz: 1, jyT: 1, jxzT: 1, stT: 0, stTxt: '', dryCool: 0, hit: false, exitT: 0, side: Math.random() < 0.5 ? 1 : -1,
    }
    world.current.pos[data.id] = S.current.pos
    world.current.cageOf[data.id] = S.current.cage
  }

  // Daftarkan/lepaskan posisi di dunia (aman untuk StrictMode & reset progres)
  useEffect(() => {
    world.current.pos[data.id] = S.current.pos
    world.current.cageOf[data.id] = S.current.cage
    return () => {
      delete world.current.pos[data.id]
      delete world.current.cageOf[data.id]
      delete posRef.current[data.id]
      freeWheel(world.current, data.id)
      freeTramp(world.current, data.id)
      freeFerris(world.current, data.id)
      // Hamster dijual/dihapus saat mengejar kuaci: lepaskan klaim agar kuaci bisa dimakan hamster lain
      const act = S.current && S.current.act
      if (act && act.t === 'eat') world.current.claimed.delete(act.id)
      if (act && act.t === 'goto' && act.seed) world.current.claimed.delete(act.seed)
    }
  }, [data.id, world, posRef])

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = S.current, W = world.current, a = anim.current, pos = s.pos
    const me = W.ham[data.id] || data // keadaan terbaru (lapar, sakit, umur, sifat) dari state React
    const say = (txt, dur = 2) => { if (emo.current) emo.current.textContent = txt; s.emoT = dur }
    // Efek interaksi dari kartu profil (elus/camilan/main): emoji di atas kepala + lompat senang (ikatan Lv. 2+)
    const fx = W.fx && W.fx[data.id]
    if (fx) { delete W.fx[data.id]; say(fx.emo, 2.2); if (fx.hop) a.hop = 1; chirp(data.voice) }
    // Belok halus: selisih sudut TERPENDEK (angDiff: -π..π, tak pernah memutar jauh), redaman eksponensial (tidak bergantung frame rate),
    // dan kecepatan putar dibatasi MAX_TURN rad/dtk supaya balik arah 180° tidak terlihat patah
    const MAX_TURN = 12
    const turn = (target, rate = 8) => {
      const step = angDiff(target, s.yaw) * (1 - Math.exp(-rate * dt)), lim = MAX_TURN * dt
      s.yaw += Math.max(-lim, Math.min(lim, step))
    }
    // Koin + notifikasi "+N 🪙" melayang di atas kepala; `fun` = tambahan kebahagiaan hamster
    const reward = (n0, fun = 0) => {
      const bm = bondCoinMult(me), n = bm !== 1 ? Math.max(1, Math.round(n0 * bm)) : n0 // bonus koin dari level ikatan
      onEarn(n)
      if (fun) onFun(data.id, fun)
      const el = pop.current
      if (!el) return
      el.textContent = `+${n} 🪙`
      if (el.animate) {
        if (s.popAnim) s.popAnim.cancel()
        s.popAnim = el.animate([
          { opacity: 1, transform: 'translateY(0px) scale(1)' },
          { opacity: 1, transform: 'translateY(-8px) scale(1.15)', offset: 0.2 },
          { opacity: 0, transform: 'translateY(-30px) scale(1)' },
        ], { duration: 1400, easing: 'ease-out' })
      }
    }
    // Setelah makan / main wahana, hamster cenderung segera buang kotoran
    const soonPoop = (p = 0.5) => { if (Math.random() < p) s.poopT = Math.min(s.poopT, rnd(2.5, 6)) }
    const release = () => {
      freeWheel(W, data.id)
      freeTramp(W, data.id)
      freeFerris(W, data.id)
      if (s.act && s.act.t === 'eat') W.claimed.delete(s.act.id)
      if (s.act && s.act.t === 'goto' && s.act.seed) W.claimed.delete(s.act.seed)
    }

    // --- tata letak kandang berubah (Mode Edit): rencana lama memakai kurva/titik lama -> batalkan, hamster dikeluarkan dari collider baru ---
    const lv = LAYOUT.cv[s.cage]
    if (s.lv !== lv) {
      s.lv = lv
      if (!(s.act && ((s.act.t === 'curve' && s.act.cage != null) || s.act.t === 'ferris'))) { // transit antar-kandang & perjalanan bianglala dibiarkan selesai (kurvanya sudah terpasang)
        release(); s.plan = []; s.act = null; s.pending = null; s.exitT = 0; s.u = 0
      }
    }

    // --- perintah dari HUD ---
    const cmd = W.cmd
    if (cmd.stamp !== s.stamp) {
      s.stamp = cmd.stamp
      if (cmd.target === data.id || (cmd.target === 'all' && (cmd.cage == null || s.cage === cmd.cage))) {
        if (s.act && (s.act.t === 'curve' || s.act.t === 'trampoline' || s.act.t === 'ferris')) s.pending = cmd.type // sedang di udara/terowongan: selesaikan dulu
        else {
          release()
          s.plan = buildPlan(cmd.type, W, data.id)
          s.act = null; s.greet = 0
        }
      }
    }

    // --- emotikon & cooldown ---
    s.cool -= dt
    s.dryCool -= dt
    s.emoT -= dt
    if (s.emoT <= 0 && emo.current && emo.current.textContent) emo.current.textContent = ''

    let sp = 0, sl = false, eat = false, groom = false
    s.jyT = 1; s.jxzT = 1 // target squash & stretch; hanya aksi trampolin yang mengubahnya
    let pitchTarget = 0
    const busy = s.act && (s.act.t === 'curve' || s.act.t === 'wheel' || s.act.t === 'trampoline' || s.act.t === 'ferris')

    // --- saling menyapa ---
    if (s.greet > 0) {
      s.greet -= dt
      const o = W.pos[s.other]
      if (o) turn(Math.atan2(o.x - pos.x, o.z - pos.z), 6)
    } else {
      if (!busy && s.cool <= 0) {
        for (const id in W.pos) {
          if (id !== data.id && W.cageOf[id] === s.cage && W.pos[id].y < 0.5 && W.pos[id].distanceTo(pos) < 1.5) {
            s.other = id; s.greet = 2; s.cool = rnd(9, 14)
            say(Math.random() < 0.5 ? '💕' : '💬', 2)
            anim.current.hop = 1
            chirp(data.voice)
            break
          }
        }
      }

      // --- ambil aksi berikutnya ---
      if (!s.act) {
        if (s.pending) { s.plan = buildPlan(s.pending, W, data.id); s.pending = null }
        if (W.edit) s.plan = [{ t: 'wait', d: 0.6 }] // Mode Edit: hamster diam di tempat agar tata letak mudah diatur
        else if (!s.plan.length) {
          // hanya kuaci di kandangnya sendiri; hamster biasa yang kenyang >= 95 mengabaikannya (Rakus tetap mengejar sampai 100%)
          const any = wantsSeeds(me) && W.seeds.some((x) => !W.claimed.has(x.id) && cageAt(x.x, x.z) === s.cage)
          const r = Math.random()
          const thirsty = isThirsty(me), wl = W.water[s.cage] ?? 0
          if (thirsty && wl > 0 && (!any || me.thirst >= 85)) {
            // Haus: berjalan ke pipa botol minum kandangnya (kuaci menunggu kecuali sudah sangat haus)
            s.plan = buildPlan('drink', W, data.id)
          } else if (thirsty && wl <= 0 && s.dryCool <= 0) {
            // Botol kosong: menengok pipa, lalu kecewa (jeda 25 dtk supaya tidak bolak-balik terus)
            s.dryCool = 25
            s.plan = buildPlan('dry', W, data.id)
          } else if (!any && W.night > 0.6 && Math.random() < (me.trait === 'sleepy' ? 0.9 : 0.6)) {
            // Malam hari: tidur meringkuk (kuaci tetap diprioritaskan, perintah HUD membangunkan)
            s.plan = [{ t: 'wait', d: rnd(8, 16), sleep: true }]
          } else if (!any && me.trait === 'sleepy' && Math.random() < 0.12) {
            s.plan = [{ t: 'wait', d: rnd(6, 10), sleep: true }] // Pemalas sesekali tidur siang
          } else if (!any && Math.random() < (me.trait === 'neat' ? 0.35 : 0.05)) {
            s.plan = [{ t: 'groom', d: rnd(2.2, 3.6) }] // Resik sering cuci muka; hamster lain sesekali
          } else {
            // Trampolin: hanya bila sudah dibeli, ada matras kosong, dan hamsternya bukan bayi / sedang sakit
            const canTramp = W.hasTrampoline && DER[s.cage].trampoline && me.stage !== 'baby' && !me.isSick && pickTrampSlot(W, s.cage, data.id, s.pos) >= 0 // ada matras kosong (kapasitas mengikuti level)
            // Wahana langit (bianglala / jet coaster): sudah dibeli, ada slot kosong, bukan bayi / sakit, tidak sedang haus atau sangat lapar
            const skyKinds = me.stage !== 'baby' && !me.isSick && !isThirsty(me) && me.hunger >= 35 ? ['ferris', 'coaster', 'bump'].filter((k) => skyOwned(W, k) && skyPick(W, k, data.id) >= 0) : []
            const skyType = skyKinds.length ? skyKinds[Math.floor(Math.random() * skyKinds.length)] : null
            const type = any ? 'seeds'
              : canTramp && Math.random() < 0.14 ? 'trampoline'
              : skyType && Math.random() < 0.1 ? skyType
              : neighborsOf(s.cage, W.cageCount, W.bridges).length > 0 // ada terowongan yang dibeli: sesekali pindah kandang
                ? (r < 0.38 ? 'wander' : r < 0.52 ? 'slide' : r < 0.66 ? 'wheel' : r < 0.8 ? 'tunnel' : r < 0.94 ? 'switchCage' : 'wander')
                : r < 0.5 ? 'wander' : r < 0.65 ? 'slide' : r < 0.8 ? 'wheel' : r < 0.95 ? 'tunnel' : 'wander'
            s.plan = buildPlan(type, W, data.id)
          }
        }
        s.act = s.plan.shift()
        s.u = 0; s.t = 0
        if (s.act.say) say(s.act.say, 2)
        if (s.act.t === 'groom') say(Math.random() < 0.5 ? '✨' : '🧼', s.act.d)
        if (s.act.t === 'wheel') {
  if (W.wheels[s.cage].occ && W.wheels[s.cage].occ !== data.id) {
    s.plan = wanderPlan(s.cage); s.act = null; return
  }
  W.wheels[s.cage].occ = data.id; say('🎡', 1.5); chirp(data.voice)
}
        if (s.act.t === 'trampoline') {
          const trs = W.trampolines[s.cage].slots, TDs = DER[s.cage].trampoline
          let slot = s.act.slot ?? 0
          if (TDs && (slot >= trampCapOf(W, s.cage) || !trampSlotFree(W, s.cage, slot, data.id))) { // matras pilihan sudah diambil hamster lain: coba matras kosong lainnya
            slot = pickTrampSlot(W, s.cage, data.id, pos)
            if (slot >= 0) { const rt = trampRoute(s.cage, slot, pos); s.act.slot = slot; s.act.ox = rt.pOut.x; s.act.oz = rt.pOut.z }
          }
          if (!W.hasTrampoline || !TDs || slot < 0 || !trs[slot]) { // belum dibeli / semua matras terisi: batal
            s.plan = wanderPlan(s.cage); s.act = null; return
          }
          const tr = trs[slot]
          tr.occ = data.id; tr.dip = 0
          s.act.st = 'in'; s.act.el = 0; s.act.i = 0; s.act.sx = pos.x; s.act.sz = pos.z
          say('🤸', 1.5); chirp(data.voice)
        }
        if (s.act.t === 'ferris') {
          const kind = s.act.ride || 'ferris', slot = skyPick(W, kind, data.id)
          if (!skyOwned(W, kind) || slot < 0) { s.plan = wanderPlan(s.cage); s.act = null; return } // belum dibeli / semua slot terisi: batal
          W[kind].slots[slot].occ = data.id
          Object.assign(s.act, { ride: kind, st: 'up', el: 0, slot, hx: pos.x, hz: pos.z, bal: 0 })
          say('🎈', 2); chirp(data.voice)
        }
        if (s.act.t === 'curve' && s.act.slide) { say('🎢', 1.5); chirp(data.voice) }
        if (s.act.t === 'curve' && s.act.drop) { say('🪂', 1.5); chirp(data.voice) }
      }

      // --- jalankan aksi ---
      const act = s.act
      if (act.t === 'goto') {
        const dx = act.x - pos.x, dz = act.z - pos.z, d = Math.hypot(dx, dz)
        act.el = (act.el || 0) + dt
        if (act.lim === undefined) act.lim = (d / Math.max(0.3, act.spd * speedMul(me))) * 3 + 3
        if (d < 0.1 || (d < 0.45 && s.hit)) s.act = null // sampai (atau tertahan halangan tepat di dekat tujuan)
        else if (act.el > act.lim) { // terjebak di balik halangan: batalkan rencana ini, hamster mengambil keputusan baru
          release(); s.plan = []; s.act = null
        } else {
          const spd = act.spd * speedMul(me) // sifat, sakit, lemah, dan senior memengaruhi kecepatan jalan
          const step = Math.min(d, spd * dt)
          pos.x += (dx / d) * step; pos.z += (dz / d) * step
          turn(Math.atan2(dx, dz), 9)
          sp = Math.min(spd * 9, 22)
        }
        pos.y = THREE.MathUtils.damp(pos.y, 0, 6, dt)
      } else if (act.t === 'curve') {
        const len = act.len || (act.len = act.c.getLength())
        const fall = act.slide || act.drop // meluncur / jatuh: makin lama makin cepat
        const spd = fall ? act.spd * (1 + 2.2 * s.u) : act.spd
        s.u = Math.min(1, s.u + (spd * dt) / len)
        const p = act.c.getPointAt(s.u)
        const tg = act.c.getTangentAt(s.u)
        pos.copy(p)
        turn(Math.atan2(tg.x, tg.z), 14)
        pitchTarget = -Math.asin(THREE.MathUtils.clamp(tg.y, act.drop ? -0.7 : -1, act.drop ? 0.7 : 1)) // arah tangen kurva (jatuhan dibatasi agar badan tidak tegak lurus)
        sl = !!fall
        sp = fall ? 0 : Math.min(spd * 9, 22)
        if (s.u >= 1) {
          if (act.reward) soonPoop(0.5)
          if (act.reward === 'slide') { reward(Math.round(RIDES.slide.base * data.rate * lvMult(W.levels.slide)), 10); onWear(data.id) }
          if (act.reward === 'drop') { reward(Math.max(1, Math.round(RIDES.tunnel.base * TUN_DROP_MULT * data.rate * lvMult(W.levels.tunnel))), 12); onWear(data.id) } // bonus koin ekstra mendarat di kandang lain
          if (act.reward === 'tunnel') { reward(Math.max(1, Math.round(RIDES.tunnel.base * data.rate * lvMult(W.levels.tunnel) * tunnelBonus(s.cage))), 5); onWear(data.id) } // +10% per potongan terowongan
          if (act.cage != null) { // selesai melintasi terowongan penghubung: kini berada di kandang baru
            s.cage = act.cage
            s.lv = LAYOUT.cv[act.cage] // versi tata letak kandang baru dicatat agar rencana lanjutan (mis. lewat terowongan di sana) tidak dibatalkan
            W.cageOf[data.id] = act.cage
            onCage(data.id, act.cage)
            say('🚇', 1.5)
          }
          s.act = null
          s.exitT = 1.5 // keluar dari wahana: dorongan keluar dari halangan dibuat halus
        }
      } else if (act.t === 'ferris') {
        // Wahana langit (bianglala / jet coaster): NAIK (balon mengangkat di tempat) -> TERBANG ke gondola/kereta -> PUTAR -> TERBANG pulang -> TURUN
        const kind = act.ride || 'ferris', F = W[kind], S = SKY[kind], sm = (e) => e * e * (3 - 2 * e)
        if (!skyOwned(W, kind) || !F) { release(); s.act = null; s.exitT = 1.5; pos.y = 0 } // dibatalkan di tengah jalan: turunkan di tempat
        else {
          act.el += dt
          if (act.st === 'up') {
            const e = Math.min(1, act.el / FW.UP)
            act.bal = Math.min(1, act.el / 0.45)
            pos.y = FW.FLY_Y * sm(e)
            if (e >= 1) { // titik pendaratan = posisi slot SAAT tiba (bukan saat berangkat), jadi dihitung dari waktu wahana mendatang
              const dur = flightTime(pos, S.seat(act.slot, F.t, FV, F))
              act.dur = dur
              act.c = ferryCurve(pos.clone(), S.seat(act.slot, F.t + dur, new THREE.Vector3(), F), true)
              act.st = 'fly1'; act.el = 0
            }
          } else if (act.st === 'fly1' || act.st === 'fly2') {
            const u = Math.min(1, act.el / act.dur), q = sm(u)
            pos.copy(act.c.getPoint(q))
            const tg = act.c.getTangent(q)
            turn(Math.atan2(tg.x, tg.z), 5)
            act.bal = act.st === 'fly1' ? (u > 0.85 ? Math.max(0, (1 - u) / 0.15) : 1) : Math.min(1, act.el / 0.45)
            if (u >= 1) {
              if (act.st === 'fly1') { act.st = 'ride'; act.el = 0; act.bal = 0; F.slots[act.slot].riding = true; say({ ferris: '🎪', coaster: '🚀', bump: '🚗' }[kind], 2) } // riding=true: mobil tabrak mulai melaju
              else { act.st = 'down'; act.el = 0 }
            }
          } else if (act.st === 'ride') {
            S.seat(act.slot, F.t, pos, F) // ikut bergerak bersama gondola / kereta / mobil
            turn(S.yaw(act.slot, F.t, F), kind === 'ferris' ? 4 : 8) // bianglala: menghadap kamera depan; coaster / mobil: searah gerak
            act.bal = 0
            if (Math.random() < dt * (kind === 'ferris' ? 0.25 : 0.5)) chirp(data.voice)
            if (act.el >= S.ride) {
              reward(Math.max(1, Math.round(RIDES[kind].base * data.rate * lvMult(W.levels[kind] || 1))), 18)
              onWear(data.id, kind) // dihitung 1 permainan wahana (misi harian) dan sedikit capek seperti wahana lain
              F.slots[act.slot].riding = false // mobil tabrak: berhenti & kembali ke sudut parkir
              F.slots[act.slot].occ = null // slot kembali tersedia untuk hamster lain
              const C0 = cageCenter(s.cage), L = nearestFree(act.hx - C0.x, act.hz - C0.z, { obst: HR + 0.05, wall: HR + 0.1, k: s.cage }) // titik semula, dicek ulang terhadap tata letak terbaru
              act.lx = C0.x + L.x; act.lz = C0.z + L.z
              const to = new THREE.Vector3(act.lx, FW.FLY_Y, act.lz)
              act.dur = flightTime(pos, to)
              act.c = ferryCurve(pos.clone(), to, false)
              act.st = 'fly2'; act.el = 0
            }
          } else { // 'down': turun perlahan di titik semula
            const e = Math.min(1, act.el / FW.UP)
            pos.x = act.lx; pos.z = act.lz; pos.y = FW.FLY_Y * (1 - sm(e))
            act.bal = e > 0.75 ? (1 - e) / 0.25 : 1
            if (e >= 1) { pos.y = 0; s.act = null; s.exitT = 1.5; soonPoop(0.5) }
          }
        }
      } else if (act.t === 'wheel') {
        s.t += dt
        const wd = DER[s.cage].wheel // pusat & arah lari roda mengikuti posisi + rotasi terbaru
        pos.x = THREE.MathUtils.damp(pos.x, wd.x, 6, dt)
        pos.z = THREE.MathUtils.damp(pos.z, wd.z, 6, dt)
        pos.y = THREE.MathUtils.damp(pos.y, 0.12, 6, dt)
        turn(wd.yaw, 8)
        sp = 17
        if (Math.random() < dt * 0.3) chirp(data.voice)
        act.acc = (act.acc || 0) + dt
        if (act.acc >= 2) { act.acc -= 2; reward(Math.max(1, Math.round(RIDES.wheel.base * data.rate * lvMult(W.levels.wheel))), 3) }
        if (s.t > act.d) { W.wheels[s.cage].occ = null; s.act = null; s.exitT = 1.5; onWear(data.id, 'wheel'); soonPoop(0.5) } // lari di roda juga mengurangi obesitas
      } else if (act.t === 'trampoline') {
        // Sesi lompat: MASUK (hop ke tengah matras) -> n PANTULAN (parabola, matras melesak, koin tiap mendarat) -> KELUAR (hop ke titik keluar)
        const TD = DER[s.cage].trampoline && DER[s.cage].trampoline.pads[act.slot], tr = W.trampolines[s.cage].slots[act.slot] // pusat & dip matras milik slot ini
        if (!TD || !tr || !W.hasTrampoline) { release(); s.act = null; s.exitT = 1.5 } // tata letak/pembelian berubah di tengah sesi
        else {
          act.el += dt
          const sag = (d) => TRP.MAT_Y - TRP.SAG * d // tinggi permukaan matras di tengah (d = kedalaman lesakan 0..1)
          const smooth = (e) => e * e * (3 - 2 * e)
          if (act.st === 'in') {
            const e = Math.min(1, act.el / TR_IN), k = smooth(e)
            pos.x = act.sx + (TD.x - act.sx) * k; pos.z = act.sz + (TD.z - act.sz) * k
            pos.y = sag(0) * k + Math.sin(Math.PI * e) * 0.55
            turn(Math.atan2(TD.x - act.sx, TD.z - act.sz), 10)
            tr.dip = 0
            if (e >= 1) { act.st = 'bounce'; act.el = 0 }
          } else if (act.st === 'bounce') {
            const u = act.el / TR_CYC, h = TR_H0 + TR_HGAIN * Math.min(act.i, 3) // makin tinggi tiap pantulan
            let dip = 0, y = 0, sv = 0
            if (u < TR_AIR) { // di udara: parabola mulus
              const x = u / TR_AIR
              y = 4 * h * x * (1 - x); sv = 1 - 2 * x // sv: +1 melesat naik, -1 jatuh
              s.yaw += dt * 3.2 // berputar santai
              const m = Math.abs(sv); s.jyT = 1 + 0.13 * m; s.jxzT = 1 - 0.06 * m // stretch memanjang saat melaju
            } else { // kontak: matras melesak, badan gepeng (squash)
              const c = (u - TR_AIR) / (1 - TR_AIR)
              dip = Math.sin(Math.PI * c); sv = -0.2
              s.jyT = 1 - 0.3 * dip; s.jxzT = 1 + 0.16 * dip
              if (!act.landed) { // mendarat: koin per pantulan + teks melayang + suara koin
                act.landed = true
                const base = RIDES.trampoline.base, lvl = W.levels.trampoline || 1
                reward(Math.max(1, Math.round(base * lvMult(lvl) * data.rate)), 0)
                coinSfx()
                say('😆', 1)
                if (Math.random() < 0.35) chirp(data.voice)
              }
            }
            pos.x = THREE.MathUtils.damp(pos.x, TD.x, 12, dt); pos.z = THREE.MathUtils.damp(pos.z, TD.z, 12, dt)
            pos.y = sag(dip) + y // kaki selalu menapak permukaan matras yang ikut melesak
            tr.dip = dip
            pitchTarget = -0.22 * sv // moncong naik saat melesat, turun saat jatuh
            if (act.el >= TR_CYC) {
              act.el -= TR_CYC; act.landed = false; act.i += 1
              if (act.i >= act.n) { act.st = 'out'; act.el = 0 }
            }
          } else { // 'out'
            const e = Math.min(1, act.el / TR_OUT), k = smooth(e)
            pos.x = TD.x + (act.ox - TD.x) * k; pos.z = TD.z + (act.oz - TD.z) * k
            pos.y = sag(0) * (1 - k) + Math.sin(Math.PI * e) * 0.5
            turn(Math.atan2(act.ox - TD.x, act.oz - TD.z), 10)
            tr.dip = 0
            if (e >= 1) { // sesi selesai: bahagia, sedikit lapar & kotor, lemak terbakar
              tr.occ = null
              onFun(data.id, TRAMPOLINE_HAPPY); onWear(data.id, 'trampoline'); soonPoop(0.5)
              say('😄', 1.5)
              s.act = null; s.exitT = 1.5
            }
          }
        }
      } else if (act.t === 'wait') {
        s.t += dt
        if (!act.sleep) s.yaw += Math.sin(state.clock.elapsedTime * 0.7 + data.yaw) * dt * 0.3
        pos.y = THREE.MathUtils.damp(pos.y, 0, 6, dt)
        if (s.t >= act.d) s.act = null
      } else if (act.t === 'groom') {
        // Berdiri dua kaki belakang (badan condong -0,68 rad, dinaikkan 0,22 agar kaki belakang tetap menapak); lengan cuci muka digerakkan di <HamsterModel>
        s.t += dt
        groom = true
        pitchTarget = -0.68 // berdiri dua kaki
        pos.y = THREE.MathUtils.damp(pos.y, 0.22, 6, dt) // pantat & kedua kaki belakang tetap menapak serbuk kayu
        if (s.t >= act.d) s.act = null
      } else if (act.t === 'drink') {
        // Menghadap dinding belakang, kepala mendongak ke pipa, kunyah-kunyah cepat; tiap ±0,6 dtk satu tegukan
        s.t += dt
        turn(act.yaw ?? Math.PI, 9) // menghadap ujung pipa (arah bergantung dinding tempat botol menempel)
        pos.y = THREE.MathUtils.damp(pos.y, 0, 6, dt)
        // Merapat halus ke titik berdiri (DRINK_GAP di depan ujung bola pipa); collider botol diabaikan lewat act.ok
        if (act.sx !== undefined) {
          pos.x = THREE.MathUtils.damp(pos.x, act.sx, 8, dt)
          pos.z = THREE.MathUtils.damp(pos.z, act.sz, 8, dt)
        }
        pitchTarget = -0.62
        eat = true
        act.acc = (act.acc || 0) + dt
        if (s.t > 0.4 && act.acc >= 0.6) {
          act.acc -= 0.6
          if ((W.water[s.cage] ?? 0) <= 0) { say('🥵', 2); s.act = null }
          else {
            onDrink(data.id, s.cage) // App: air botol berkurang, kehausan hamster turun
            gulp()
            W.drip[s.cage] = 0.35
            act.n -= 1
            if (act.n <= 0) { say('😌', 1.5); s.act = null }
          }
        }
        if (s.act && s.t > 8) s.act = null
      } else if (act.t === 'eat') {
        s.t += dt
        eat = true
        if (s.t > 0.9) {
  onEat(act.id, data.id) // App: hapus kuaci, naikkan hunger & happiness hamster ini
  reward(SEED_COIN * data.rate)
  W.seeds = W.seeds.filter((x) => x.id !== act.id)
  W.claimed.delete(act.id)
  say('😋', 1.5)
  chirp(data.voice)
  soonPoop(me.trait === 'foodie' ? 0.9 : 0.5)
  s.act = null
}
      }
    }

    // --- kotoran: dijatuhkan berkala (atau segera setelah makan/main) saat hamster berjalan/diam di lantai terbuka ---
    s.poopT -= dt
    if (s.poopT <= 0 && !W.edit) {
      const pa = s.act
      if (pa && (pa.t === 'goto' || (pa.t === 'wait' && !pa.sleep)) && pos.y < 0.2 && s.greet <= 0 && s.exitT <= 0) {
        const Cp = cageCenter(s.cage)
        const bx = pos.x - Math.sin(s.yaw) * 0.25, bz = pos.z - Math.cos(s.yaw) * 0.25 // sedikit di belakang hamster
        if (obstDist(bx - Cp.x, bz - Cp.z, undefined, s.cage) > 0.3 && wallDist(bx - Cp.x, bz - Cp.z) > 0.45) {
          onPoop(data.id, s.cage, bx, bz)
          s.poopT = rnd(40, 80)
        } else s.poopT = 2 // posisi kurang pas (dekat wahana/dinding): coba lagi sebentar lagi
      }
    }

    // --- tabrakan dengan halangan kandang & dinding (tidak berlaku saat menaiki wahana / berlari di roda) ---
    // Hamster menyusuri tepi halangan (sliding) alih-alih menembusnya; `ok` = grup wahana yang sedang dituju.
    s.exitT -= dt
    s.wfT = (s.wfT || 0) - dt
    const ca = s.act
    const okG = ca ? ca.ok : s.okPrev
    s.okPrev = okG
    s.hit = false
    const riding = !!(ca && (ca.t === 'curve' || ca.t === 'wheel' || ca.t === 'trampoline' || ca.t === 'ferris')) // sedang di wahana (jalur lengkung / roda / trampolin)

    // --- pemisah antar-hamster: saling dorong halus agar badan tidak menumpuk ---
    // Dijalankan SEBELUM tabrakan halangan, sehingga dorongan yang menyeret ke dinding/halangan tetap dikoreksi oleh collide() di bawah.
    const myR = (me.stage === 'baby' ? 0.22 : me.stage === 'juvenile' ? 0.28 : 0.34) * (isObese(me) ? 1.25 : 1)
    if (!riding) {
      const allPos = posRef.current
      for (const otherId in allPos) {
        if (otherId === data.id) continue
        const o = allPos[otherId]
        if (!o || o.cage !== s.cage || o.riding || Math.abs(o.y - pos.y) > 0.5) continue
        const dx = pos.x - o.x, dz = pos.z - o.z
        const distSq = dx * dx + dz * dz
        const minDist = myR + o.r
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001
          const push = (minDist - dist) * 0.5 // dibagi dua: hamster lain ikut mendorong dirinya sendiri
          if (distSq < 1e-6) { pos.x += push * Math.cos(s.yaw); pos.z += push * Math.sin(s.yaw) } // persis menumpuk: dorong ke arah acak-stabil
          else { pos.x += (dx / dist) * push; pos.z += (dz / dist) * push }
        }
      }
    }

    if (!riding) {
      const C0 = cageCenter(s.cage), lx = pos.x - C0.x, lz = pos.z - C0.z
      let r = collide(lx, lz, okG, s.cage)
      if (r.hit) {
        s.hit = true
        if (ca && ca.t === 'goto') {
          const nl = Math.hypot(r.nx, r.nz)
          if (nl > 1e-4) {
            const nx = r.nx / nl, nz = r.nz / nl
            const gx = ca.x - pos.x, gz = ca.z - pos.z, gl = Math.hypot(gx, gz) || 1
            let tx = -nz, tz = nx
            const dp = (tx * gx + tz * gz) / gl // arah singgung mana yang lebih dekat ke tujuan
            // Susur dinding: arah putar DIKUNCI selama masih menempel halangan (+0,5 dtk) supaya tidak berganti-ganti tiap frame
            // (penyebab hamster berosilasi di sudut/lengkung saat tujuan nyaris tegak lurus bidang halangan).
            if (!(s.wfT > 0)) s.wfSign = Math.abs(dp) < 0.25 ? s.side : dp < 0 ? -1 : 1
            s.wfT = 0.5
            tx *= s.wfSign; tz *= s.wfSign
            const slide = ca.spd * speedMul(me) * dt * 0.9
            r = collide(r.x + tx * slide, r.z + tz * slide, okG, s.cage)
          }
        }
      }
      let ox = r.x - lx, oz = r.z - lz
      const L = Math.hypot(ox, oz), cap = s.exitT > 0 ? 3 * dt : Infinity // setelah keluar wahana: didorong keluar pelan-pelan
      if (L > cap) { ox *= cap / L; oz *= cap / L }
      pos.x += ox; pos.z += oz
    }

    // Simpan posisi terbaru agar bisa dibaca hamster lain pada frame berikutnya
    posRef.current[data.id] = { x: pos.x, y: pos.y, z: pos.z, r: myR, cage: s.cage, riding }

    // --- Deteksi anti-stuck ---
    // Posisi dicatat tiap STUCK_SAMPLE detik saat hamster sedang BERJALAN (aksi 'goto': jalan bebas, kuaci, air, wahana, mulut terowongan).
    // Perpindahan terlalu kecil selama >= 1,2 dtk -> belok ke waypoint bebas halangan; masih tertahan >= 2,5 dtk -> dipindah (nudge)
    // ke titik lantai terbuka terdekat & kembali ke mode jalan bebas.
    {
      const K = s.stk || (s.stk = { t: 0, x: pos.x, z: pos.z, stuck: 0, idle: 0, lv: 0 })
      const wa = s.act
      const walking = !!wa && wa.t === 'goto' && s.greet <= 0 && Math.hypot(wa.x - pos.x, wa.z - pos.z) > 0.6
      if (!walking) {
        K.idle += dt; K.t = 0; K.x = pos.x; K.z = pos.z
        if (K.idle > 1.5) { K.stuck = 0; K.lv = 0 } // sempat diam/menyapa/menunggu cukup lama: bukan tertahan
      } else {
        K.idle = 0; K.t += dt
        if (K.t >= STUCK_SAMPLE) {
          const moved = Math.hypot(pos.x - K.x, pos.z - K.z)
          const expect = wa.spd * speedMul(me) * K.t // jarak yang seharusnya ditempuh
          if (moved < Math.max(0.06, expect * 0.25)) K.stuck += K.t
          else { K.stuck = 0; K.lv = 0 }
          K.t = 0; K.x = pos.x; K.z = pos.z
          const C1 = cageCenter(s.cage), lx = pos.x - C1.x, lz = pos.z - C1.z
          const nudge = () => {
            // Tahap 2: pindahkan ke lantai terbuka terdekat di kandangnya, buang rencana lama, kembali jalan bebas
            const p = nearestFree(lx, lz, { obst: WP_OBST, wall: HR + 0.3, k: s.cage })
            pos.x = C1.x + p.x; pos.z = C1.z + p.z; pos.y = 0
            release(); s.plan = wanderPlan(s.cage); s.act = null; s.exitT = 0; s.hit = false
            K.stuck = 0; K.lv = 2; K.x = pos.x; K.z = pos.z
            say('😵', 1.2)
          }
          if (K.stuck >= 2.5 && K.lv < 2) nudge()
          else if (K.stuck >= 1.2 && K.lv < 1) {
            // Tahap 1: waypoint belok baru yang bebas halangan (menjauhi halangan terdekat, condong ke tujuan semula)
            const sp = escapeSpot(lx, lz, wa.x - C1.x, wa.z - C1.z, wa.ok, s.cage)
            if (!sp || (wa.retry || 0) >= 2) nudge()
            else {
              s.plan.unshift({ ...wa, retry: (wa.retry || 0) + 1, el: 0, lim: undefined }) // lanjutkan tujuan semula setelah belok
              s.act = { t: 'goto', x: C1.x + sp.x, z: C1.z + sp.z, spd: Math.max(1.3, wa.spd), ok: wa.ok, el: 0 }
              s.side = -s.side; s.wfT = 0 // ganti sisi susur dinding berikutnya
              K.lv = 1
              say('❓', 1)
            }
          }
        }
      }
    }

    s.pitch = THREE.MathUtils.damp(s.pitch, pitchTarget, 10, dt)
    a.speed = sp; a.slide = sl; a.eat = eat; a.groom = groom
    g.current.position.copy(pos)
    g.current.rotation.set(s.pitch, s.yaw, 0, 'YXZ')
    const fbal = s.act && s.act.t === 'ferris' ? Math.max(0, Math.min(1, s.act.bal || 0)) : 0 // balon jemputan bianglala
    if (bal.current) { bal.current.visible = fbal > 0.02; bal.current.scale.setScalar(Math.max(0.02, fbal)) }

    // Tidur: badan meringkuk (pipih & melebar) di grup luar, tanpa menyentuh <HamsterModel>
    const sleeping = !!(s.act && s.act.sleep && s.greet <= 0)
    s.sleepK = THREE.MathUtils.damp(s.sleepK, sleeping ? 1 : 0, 5, dt)
    // Obesitas: lebar & kedalaman badan membesar proporsional hingga OBESITY_SCALE_MAX (1,38×) saat obesity = 100
    const obT = Math.min(1, Math.max(0, (me.obesity ?? 0) / 100))
    s.obK = THREE.MathUtils.damp(s.obK == null ? obT : s.obK, obT, 3, dt)
    const fat = 1 + (OBESITY_SCALE_MAX - 1) * s.obK
    s.jy = THREE.MathUtils.damp(s.jy, s.jyT, 24, dt); s.jxz = THREE.MathUtils.damp(s.jxz, s.jxzT, 24, dt) // squash & stretch lompatan trampolin
    g.current.scale.set((1 + 0.05 * s.sleepK) * fat * s.jxz, (1 - 0.2 * s.sleepK) * s.jy, (1 + 0.05 * s.sleepK) * fat * s.jxz)

    // Ikon status di atas kepala (diperbarui ~3x per detik, DOM hanya ditulis saat berubah)
    s.stT -= dt
    if (s.stT <= 0) {
      s.stT = 0.3
      const txt = statusIcons(me, { sleeping, now: W.gameNow() })
      if (badge.current && s.stTxt !== txt) { badge.current.textContent = txt; s.stTxt = txt }
    }
  })

  return (
    <group
      ref={g}
      onClick={(e) => {
        e.stopPropagation()
        initAudio()
        chirp(data.voice)
        anim.current.hop = 1
        onSelect(data.id)
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
      }}
    >
      <FerryBalloon bref={bal} k={data.cageIndex ?? 0} world={world} />
      <ModelBoundary><Suspense fallback={null}><HamsterModel anim={anim} species={data} /></Suspense></ModelBoundary>
      {/* Anchor <Html> = tepi bawah label (translate -50%,-100%): label tumbuh ke atas, tidak turun menutupi kepala */}
      <Html position={[0, 1.55 + (speciesVisual(data).baseScale * (AGE_SCALE[data.stage] ?? 1) - 1) * 1.1, 0]} distanceFactor={6.5} zIndexRange={[10, 0]}
        style={{ pointerEvents: 'none', transform: 'translate(-50%, -100%)' }}>
        <div className="flex flex-col items-center select-none">
          {/* elemen tetap ter-mount (ref dipakai useFrame); disembunyikan lewat kelas hidden */}
          <div className={`flex flex-col items-center ${showFull ? '' : 'hidden'}`}>
            <div ref={pop} className="h-4 text-[11px] font-extrabold text-amber-600 opacity-0 whitespace-nowrap"
              style={{ textShadow: '0 1px 3px #fff, 0 0 6px #fff' }} />
            <div ref={emo} className="h-6 text-lg leading-6" />
            <div ref={badge} className="h-5 text-sm leading-5 whitespace-nowrap" style={{ textShadow: '0 1px 3px #fff' }} />
            <div className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shadow whitespace-nowrap transition ${tutHl ? 'tut-ring ' : ''}${
              selected ? 'bg-amber-400 text-amber-950 ring-2 ring-white' : 'bg-white/85 text-amber-900'}`}>
              {bondAccessory(data)}{STAGE_INFO[data.stage] ? STAGE_INFO[data.stage].ic : ''} {data.name}
            </div>
          </div>
          {showMini && (
            <span className="block w-2.5 h-2.5 rounded-full ring-2 ring-white shadow" style={{ background: speciesVisual(data).tint }} />
          )}
        </div>
      </Html>
    </group>
  )
}
// Memo: hamster hanya di-render ulang bila datanya sendiri berubah (bukan tiap koin bertambah / hamster lain makan)
const HamsterMemo = React.memo(Hamster)

export { Hamster, HamsterMemo }
