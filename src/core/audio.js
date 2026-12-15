

/* ------------------------ Efek suara (Web Audio) -------------------- */
const audio = { ctx: null, on: true, last: 0 }
function initAudio() {
  try {
    if (!audio.ctx) {
      const C = window.AudioContext || window.webkitAudioContext
      audio.ctx = new C()
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume()
  } catch (e) { /* audio tidak tersedia */ }
}
function chirp(voice = 1) {
  const ctx = audio.ctx
  if (!ctx || !audio.on || ctx.state !== 'running') return
  if (ctx.currentTime - audio.last < 0.35) return
  audio.last = ctx.currentTime
  const n = 2 + Math.floor(Math.random() * 2)
  for (let i = 0; i < n; i++) {
    const t0 = ctx.currentTime + i * 0.11
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    const f = (1700 + Math.random() * 500) * voice
    o.type = 'sine'
    o.frequency.setValueAtTime(f, t0)
    o.frequency.exponentialRampToValueAtTime(f * 1.5, t0 + 0.06)
    o.frequency.exponentialRampToValueAtTime(f * 1.1, t0 + 0.1)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11)
    o.connect(g).connect(ctx.destination)
    o.start(t0)
    o.stop(t0 + 0.13)
  }
}

// Tegukan air (blip rendah menurun) & suara air dituang. Dibatasi agar tidak menumpuk saat banyak hamster minum.
function gulp() {
  const ctx = audio.ctx
  if (!ctx || !audio.on || ctx.state !== 'running') return
  if (ctx.currentTime - (audio.lastGulp || 0) < 0.25) return
  audio.lastGulp = ctx.currentTime
  const t0 = ctx.currentTime
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'
  o.frequency.setValueAtTime(430, t0)
  o.frequency.exponentialRampToValueAtTime(160, t0 + 0.12)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17)
  o.connect(g).connect(ctx.destination)
  o.start(t0)
  o.stop(t0 + 0.19)
}
function splash() {
  const ctx = audio.ctx
  if (!ctx || !audio.on || ctx.state !== 'running') return
  for (let i = 0; i < 4; i++) {
    const t0 = ctx.currentTime + i * 0.07
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(300 + i * 120, t0)
    o.frequency.exponentialRampToValueAtTime(180 + i * 60, t0 + 0.09)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11)
    o.connect(g).connect(ctx.destination)
    o.start(t0)
    o.stop(t0 + 0.13)
  }
}

// Denting koin (dua nada tinggi naik) tiap pantulan trampolin. Dibatasi agar tidak menumpuk saat banyak koin masuk bersamaan.
function coinSfx() {
  const ctx = audio.ctx
  if (!ctx || !audio.on || ctx.state !== 'running') return
  if (ctx.currentTime - (audio.lastCoin || 0) < 0.12) return
  audio.lastCoin = ctx.currentTime
  ;[0, 0.07].forEach((dly, i) => {
    const t0 = ctx.currentTime + dly
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'square'
    o.frequency.setValueAtTime(i ? 1568 : 1175, t0)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (i ? 0.2 : 0.09))
    o.connect(g).connect(ctx.destination)
    o.start(t0)
    o.stop(t0 + 0.22)
  })
}

export { audio, initAudio, chirp, gulp, splash, coinSfx }
