// One shared room for the score, metal impacts, and distant bells.
let ctx, master, mix, noise, strings, enabled = false
let suspendTimer, scoreTimer, nextBar = 0, bar = 0
const last = new Map()
const random = (min, max) => min + Math.random() * (max - min)
const pitch = note => 440 * 2 ** ((note - 69) / 12)

function initAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return
  ctx = new Audio()
  master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)

  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -13
  limiter.knee.value = 9
  limiter.ratio.value = 5
  limiter.attack.value = .003
  limiter.release.value = .18
  limiter.connect(master)
  mix = ctx.createGain()
  mix.connect(limiter)

  const rate = ctx.sampleRate
  noise = ctx.createBuffer(1, 2 * rate, rate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = random(-1, 1)

  const room = ctx.createConvolver()
  const impulse = ctx.createBuffer(2, Math.floor(rate * 1.9), rate)
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel)
    for (let i = Math.floor(rate * .026); i < samples.length; i++)
      samples[i] = random(-1, 1) * (1 - i / samples.length) ** 2.8
  }
  room.buffer = impulse
  const wet = ctx.createGain()
  wet.gain.value = .38
  mix.connect(room).connect(wet).connect(limiter)

  const harmonics = [0, 1, .47, .25, .14, .08, .06, .042, .02, .016, .008]
  strings = ctx.createPeriodicWave(new Float32Array(harmonics.length), Float32Array.from(harmonics))
  document.addEventListener('visibilitychange', syncAudio)
}

function syncAudio() {
  if (!ctx) return
  clearTimeout(suspendTimer)
  clearTimeout(scoreTimer)
  const live = enabled && !document.hidden
  master.gain.setTargetAtTime(live ? .78 : 0, ctx.currentTime, .018)
  if (live) {
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    scheduleScore()
  } else {
    suspendTimer = setTimeout(() => ctx.suspend().catch(() => {}), 120)
  }
}

export function setAudio(on) {
  if (enabled === on && (!on || ctx?.state === 'running')) return
  enabled = on
  if (on && !ctx) {
    try { initAudio() } catch { ctx = null }
  }
  syncAudio()
}

// Delayed starts and all envelopes run on the audio clock.
function envelope(node, t, length, volume, attack) {
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0, t)
  amp.gain.linearRampToValueAtTime(volume, t + attack)
  if (attack > .3) amp.gain.linearRampToValueAtTime(volume * .55, t + length * .7)
  amp.gain.exponentialRampToValueAtTime(.00001, t + length)
  node.connect(amp).connect(mix)
}

function tone(t, from, to, length, volume, type = 'sine', attack = .004) {
  const osc = ctx.createOscillator()
  if (type === 'strings') osc.setPeriodicWave(strings)
  else osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length * .72)
  envelope(osc, t, length, volume, attack)
  osc.start(t)
  osc.stop(t + length)
}

function rush(t, from, to, length, volume, attack = .01, resonance = .75) {
  const src = ctx.createBufferSource()
  src.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = resonance
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + length * .73)
  src.connect(filter)
  envelope(filter, t, length, volume, attack)
  src.start(t, random(0, 2 - length))
  src.stop(t + length)
}

function bell(t, hz, volume, duration = 1) {
  tone(t, hz, hz, duration, volume)
  tone(t, hz * 2.01, hz * 2, duration * .65, volume * .4)
  tone(t, hz * 3.96, hz * 3.97, duration * .32, volume * .19)
}

// Eight slow measures. The same bell motif changes register on the second pass.
const score = [
  [38, 45, 53, 64, 65, 69], [34, 41, 50, 62, 60, 57],
  [31, 38, 46, 58, 57, 53], [33, 40, 51, 52, 57, 61],
  [38, 45, 53, 69, 65, 62], [36, 43, 51, 63, 62, 58],
  [34, 41, 50, 57, 53, 62], [33, 40, 49, 61, 64, 57]
]

function scheduleScore() {
  const now = ctx.currentTime
  if (nextBar < now) nextBar = now + .04
  if (nextBar < now + .8) {
    const t = nextBar
    const notes = score[bar % score.length]
    for (let i = 0; i < 3; i++) {
      const f = pitch(notes[i])
      const volume = [.060, .024, .016][i]
      tone(t, f * .997, f, 8, volume, 'strings', 1.8)
      tone(t + .2, f * 1.004, f * 1.003, 7.7, volume * .7, 'strings', 2.2)
    }
    if (bar % 4 === 0) bell(t, pitch(50), .072, 5.8)
    if (bar % 2) tone(t, 104, 39, 1.8, .064, 'sine', .025)
    for (let i = 0; i < 3; i++) {
      const f = pitch(notes[3 + i] + (bar >= 8 ? 12 : 0))
      const at = t + [1.5, 3.75, 4.5][i]
      tone(at, f, f, 3.3, .024, 'triangle', .022)
      tone(at, f * 2.006, f * 2, 1.6, .009)
    }
    bar = (bar + 1) % (score.length * 2)
    nextBar += 6
  }
  scoreTimer = setTimeout(scheduleScore, 500)
}

const gaps = { hit: .065, hurt: .18, fire: .13, zap: .12, coin: .11, loot: .2 }

export function sound(id) {
  if (!ctx || !enabled || document.hidden) return
  const t = ctx.currentTime + .005
  if (t - (last.get(id) ?? -1) < (gaps[id] ?? .06)) return
  last.set(id, t)
  const v = random(.92, 1.08)
  switch (id) {
    case 'swing':
      rush(t, 360 * v, 3200, .27, .49, .078)
      tone(t + .05, 295 * v, 70, .26, .13, 'triangle', .034)
      break
    case 'arrow':
      tone(t, 470 * v, 127, .24, .12, 'strings')
      rush(t, 4400, 740, .23, .28, .022, 2)
      break
    case 'magic':
      tone(t, 360 * v, 1290, .55, .1, 'triangle', .058)
      rush(t, 670, 3800, .55, .21, .09)
      break
    case 'fire':
      rush(t, 1800, 120, .82, .51, .04)
      tone(t, 112 * v, 35, .59, .24, 'triangle', .055)
      break
    case 'zap':
      for (let i = 0; i < 3; i++) rush(t + i * .037, 5800 * v, 200, .18, .33)
      tone(t, 1220 * v, 81, .23, .105, 'sawtooth')
      break
    case 'crack':
      tone(t, 157 * v, 35, .66, .32, 'triangle')
      rush(t, 2300, 108, .45, .49)
      rush(t + .085, 1060, 55, .6, .48)
      break
    case 'hit':
      rush(t, 2200 * v, 320, .14, .36, .003)
      tone(t, 182 * v, 48, .24, .21, 'triangle')
      bell(t, 780 * v, .04, .21)
      break
    case 'hurt':
      rush(t, 780, 160, .23, .38)
      tone(t, 164 * v, 67, .38, .23, 'strings')
      break
    case 'rope':
      rush(t, 800, 420, 1.38, .28, .27, 2)
      tone(t, 57, 119, 3.5, .14, 'strings', .8)
      break
    case 'snap':
      rush(t, 5300, 240, .32, .45)
      bell(t + .04, 349, .1, 1.8)
      break
    case 'toll':
      bell(t, 98, .235, 4)
      tone(t, 148, 143, 3.4, .095)
      break
    case 'eighth':
      for(let j=0;j<8;j++)bell(t+j*.49, j===7?87:175,j===7?.24:.084, j===7?5:2.1)
      break
    case 'coin':
      bell(t, 1397 * v, .05, .28)
      bell(t + .045, 2093 * v, .045, .37)
      break
    case 'loot':
      bell(t, 740, .08, .67)
      bell(t + .082, 1109, .064, .91)
      break
    case 'level':
    case 'win':
      (id === 'win' ? [50, 57, 62, 65, 69, 74] : [62, 65, 69, 74]).forEach((n, i) =>
        bell(t + i * .138, pitch(n), .1, 2.3))
      rush(t, 250, 2700, 1.4, .11, .31)
      break
    case 'boss':
    case 'death':
      bell(t, id === 'boss' ? 98 : 73.4, .24, 4.4)
      tone(t, 110, 48, 3, .14, 'strings', .12)
      rush(t, 950, 120, 1.9, .39, .2)
      break
    case 'click':
      rush(t, 2700, 890, .075, .16, .002)
      bell(t, 410 * v, .05, .17)
      break
    case 'dash':
      rush(t, 2300, 240, .41, .42, .046)
      tone(t, 234, 59, .4, .11, 'triangle', .041)
      break
    case 'nova':
      tone(t, 96, 32, 1.3, .32, 'triangle', .04)
      rush(t, 240, 6200, 1.15, .43, .19)
      bell(t + .16, 587, .093, 1.6)
      break
    case 'potion':
      for (let i = 0; i < 4; i++) tone(t + i * .065, 190 + i * 75, 680 + i * 170, .18, .106, 'sine', .013)
      break
  }
}
