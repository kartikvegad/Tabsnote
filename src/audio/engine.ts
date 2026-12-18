import { buildPlayEvents, type PlayEvent } from '../model/playback'
import { midiToFrequency } from '../model/pitch'
import { renderPluck } from './pluck'
import { PPQ, buildTempoMap, measureStartTicks, secondsToTicks, ticksToSeconds, type TempoMap } from '../model/timing'
import type { Project } from '../model/types'

export interface PlaybackSnapshot {
  project: Project
  speed: number
  volume: number
  muted: boolean
  metronome: boolean
  loop: boolean
  loopStart: number
  loopEnd: number
}

interface LoopWindow {
  active: boolean
  startTick: number
  endTick: number
  span: number
}

type TickListener = (tick: number, status: 'playing' | 'paused' | 'stopped') => void

export class PlaybackEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private metro: GainNode | null = null
  private nodes: AudioScheduledSourceNode[] = []
  private scheduled = new Map<string, number>()
  private playing = false
  private originAudio = 0
  private originTick = 0
  private heldTick = 0
  private generation = 0
  private timer = 0
  private raf = 0
  private lastEmit = 0
  private stamp = ''
  private getSnapshot: () => PlaybackSnapshot = () => {
    throw new Error('Playback is not attached.')
  }
  private onTick: TickListener = () => {}
  private onError: (message: string) => void = () => {}

  attach(getSnapshot: () => PlaybackSnapshot, onTick: TickListener, onError: (message: string) => void) {
    this.getSnapshot = getSnapshot
    this.onTick = onTick
    this.onError = onError
  }

  private ensure(): AudioContext {
    if (this.ctx && this.master && this.metro) return this.ctx
    const ctx = new AudioContext()
    const master = ctx.createGain()
    const metro = ctx.createGain()
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -16
    compressor.knee.value = 12
    compressor.ratio.value = 3
    compressor.attack.value = 0.004
    compressor.release.value = 0.18
    master.connect(compressor)
    metro.connect(master)
    compressor.connect(ctx.destination)
    this.ctx = ctx
    this.master = master
    this.metro = metro
    return ctx
  }

  play(fromTick?: number) {
    let ctx: AudioContext
    try {
      ctx = this.ensure()
    } catch {
      this.onError('This browser could not start audio.')
      return
    }
    void ctx.resume()
    const snap = this.read()
    this.generation += 1
    this.stopNodes()
    this.scheduled.clear()
    this.playing = true
    const map = buildTempoMap(snap.project)
    const start = fromTick ?? this.heldTick
    this.originTick = clamp(start, 0, Math.max(0, map.totalTicks - 1))
    this.originAudio = ctx.currentTime + 0.05
    this.heldTick = this.originTick
    this.stamp = ''
    this.pump(this.generation)
    this.frame(this.generation)
  }

  pause() {
    if (!this.playing) return
    this.heldTick = this.currentTick(this.read())
    this.playing = false
    this.generation += 1
    this.stopNodes()
    window.clearTimeout(this.timer)
    cancelAnimationFrame(this.raf)
    this.onTick(this.heldTick, 'paused')
  }

  stop() {
    const snap = this.readSafe()
    this.playing = false
    this.generation += 1
    this.stopNodes()
    window.clearTimeout(this.timer)
    cancelAnimationFrame(this.raf)
    const tick = snap?.loop ? measureStart(snap.project, snap.loopStart) : 0
    this.heldTick = tick
    this.originTick = tick
    this.onTick(tick, 'stopped')
  }

  private read(): PlaybackSnapshot {
    const snap = this.getSnapshot()
    return { ...snap, speed: clamp(snap.speed, 0.25, 2) }
  }

  private readSafe(): PlaybackSnapshot | null {
    try {
      return this.read()
    } catch {
      return null
    }
  }

  private currentTick(snap: PlaybackSnapshot): number {
    if (!this.ctx || !this.playing) return this.heldTick
    const map = buildTempoMap(snap.project)
    const elapsed = Math.max(0, (this.ctx.currentTime - this.originAudio) * snap.speed)
    const raw = secondsToTicks(ticksToSeconds(this.originTick, map) + elapsed, map)
    return this.wrapTick(raw, snap, map)
  }

  private wrapTick(raw: number, snap: PlaybackSnapshot, map: TempoMap): number {
    const loop = this.loopOf(snap, map)
    if (!loop.active) return Math.min(raw, map.totalTicks)
    if (raw < loop.endTick) return raw
    const over = ticksToSeconds(raw, map) - ticksToSeconds(loop.endTick, map)
    const span = ticksToSeconds(loop.endTick, map) - ticksToSeconds(loop.startTick, map)
    if (span <= 0) return loop.startTick
    const mod = ((over % span) + span) % span
    return secondsToTicks(ticksToSeconds(loop.startTick, map) + mod, map)
  }

  private loopOf(snap: PlaybackSnapshot, map: TempoMap): LoopWindow {
    if (!snap.loop) return { active: false, startTick: 0, endTick: map.totalTicks, span: 0 }
    const start = Math.max(0, Math.min(snap.loopStart, snap.project.measures.length - 1))
    const end = Math.max(start, Math.min(snap.loopEnd, snap.project.measures.length - 1))
    const startTick = measureStart(snap.project, start)
    const endTick = end + 1 >= snap.project.measures.length ? map.totalTicks : measureStart(snap.project, end + 1)
    const span = Math.max(0, (ticksToSeconds(endTick, map) - ticksToSeconds(startTick, map)) / snap.speed)
    return { active: endTick > startTick, startTick, endTick, span }
  }

  private pump = (generation: number) => {
    if (generation !== this.generation || !this.playing || !this.ctx || !this.master || !this.metro) return
    const snap = this.read()
    const now = this.ctx.currentTime
    const stamp = `${snap.project.updatedAt}:${snap.speed}:${snap.loop}:${snap.loopStart}:${snap.loopEnd}`
    if (this.stamp && this.stamp !== stamp) {
      const tick = this.currentTick(snap)
      this.stopNodes()
      this.originTick = tick
      this.originAudio = now + 0.03
    }
    this.stamp = stamp
    this.master.gain.setValueAtTime(snap.muted ? 0 : snap.volume, now)
    this.metro.gain.setValueAtTime(snap.metronome && !snap.muted ? 1 : 0, now)
    const map = buildTempoMap(snap.project)
    const loop = this.loopOf(snap, map)
    if (!loop.active && this.currentTick(snap) >= map.totalTicks - 1 && map.totalTicks > 0) {
      this.stop()
      return
    }
    const horizon = now + 0.28
    for (const [key, when] of this.scheduled) {
      if (when < now - 0.4) this.scheduled.delete(key)
    }
    for (const event of buildPlayEvents(snap.project)) {
      if (loop.active && (event.tick < loop.startTick || event.tick >= loop.endTick) && event.tick < this.originTick) continue
      if (loop.active && (event.tick < loop.startTick || event.tick >= loop.endTick)) {
        this.scheduleOnce(event, event.tick, snap, map, horizon, now)
        continue
      }
      this.scheduleLooped(event, event.tick, snap, map, loop, horizon, now)
    }
    if (snap.metronome) {
      let abs = 0
      snap.project.measures.forEach((measure, index) => {
        const beats = measure.timeSignature?.beats ?? snap.project.timeSignature.beats
        const beatValue = measure.timeSignature?.beatValue ?? snap.project.timeSignature.beatValue
        const beatTicks = (PPQ * 4) / beatValue
        const length = beats * beatTicks
        for (let beat = 0; beat < beats; beat += 1) {
          const tick = abs + beat * beatTicks
          const accent = beat === 0
          if (loop.active && (tick < loop.startTick || tick >= loop.endTick)) this.scheduleClick(tick, accent, snap, map, loop, horizon, now, false)
          else this.scheduleClick(tick, accent, snap, map, loop, horizon, now, true)
        }
        abs += length
        void index
      })
    }
    this.timer = window.setTimeout(() => this.pump(generation), 45)
  }

  private scheduleOnce(event: PlayEvent, tick: number, snap: PlaybackSnapshot, map: TempoMap, horizon: number, now: number) {
    if (tick < this.originTick) return
    const when = this.audioTime(tick, snap, map)
    if (when < now - 0.03 || when > horizon) return
    this.fire(event, when, snap, map)
  }

  private scheduleLooped(
    event: PlayEvent,
    tick: number,
    snap: PlaybackSnapshot,
    map: TempoMap,
    loop: LoopWindow,
    horizon: number,
    now: number,
  ) {
    const first = this.audioTime(tick, snap, map)
    if (!loop.active || loop.span <= 0) {
      if (tick < this.originTick || first < now - 0.03 || first > horizon) return
      this.fire(event, first, snap, map)
      return
    }
    let when = first
    if (when < now - 0.03) {
      const steps = Math.ceil((now - 0.03 - when) / loop.span)
      when += steps * loop.span
    }
    let guard = 0
    while (when <= horizon && guard < 6) {
      this.fire(event, when, snap, map)
      when += loop.span
      guard += 1
    }
  }

  private scheduleClick(
    tick: number,
    accent: boolean,
    snap: PlaybackSnapshot,
    map: TempoMap,
    loop: LoopWindow,
    horizon: number,
    now: number,
    looped: boolean,
  ) {
    const times: number[] = []
    const first = this.audioTime(tick, snap, map)
    if (!looped || !loop.active || loop.span <= 0) {
      if (tick >= this.originTick && first >= now - 0.03 && first <= horizon) times.push(first)
    } else {
      let when = first
      if (when < now - 0.03) when += Math.ceil((now - 0.03 - when) / loop.span) * loop.span
      let guard = 0
      while (when <= horizon && guard < 6) {
        times.push(when)
        when += loop.span
        guard += 1
      }
    }
    for (const when of times) {
      const key = `metro:${tick}:${when.toFixed(3)}`
      if (this.scheduled.has(key) || !this.ctx || !this.metro) continue
      this.scheduled.set(key, when)
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = accent ? 1760 : 1180
      gain.gain.setValueAtTime(accent ? 0.18 : 0.09, when)
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.03)
      osc.connect(gain)
      gain.connect(this.metro)
      osc.start(when)
      osc.stop(when + 0.04)
      this.nodes.push(osc)
    }
  }

  private fire(event: PlayEvent, when: number, snap: PlaybackSnapshot, map: TempoMap) {
    const key = `${event.noteId}:${when.toFixed(3)}`
    if (this.scheduled.has(key) || !this.ctx || !this.master) return
    this.scheduled.set(key, when)
    const startSec = ticksToSeconds(event.tick, map)
    const endSec = ticksToSeconds(event.tick + Math.max(PPQ / 16, event.soundTicks), map)
    const dur = Math.max(0.05, (endSec - startSec) / snap.speed)
    if (event.graceMidi != null) this.pluck(event.graceMidi, when - 0.045, 0.07, event.velocity * 0.45, { soft: true })
    this.pluck(event.midi, when, dur, event.velocity, event)
  }

  private audioTime(tick: number, snap: PlaybackSnapshot, map: TempoMap): number {
    const delta = ticksToSeconds(tick, map) - ticksToSeconds(this.originTick, map)
    return this.originAudio + delta / snap.speed
  }

  private pluck(
    midi: number,
    when: number,
    duration: number,
    velocity: number,
    event: Partial<PlayEvent> & { soft?: boolean },
  ) {
    if (!this.ctx || !this.master || when < 0) return
    const ctx = this.ctx
    const freq = Math.max(40, midiToFrequency(midi))
    if (event.dead) {
      const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
      const src = ctx.createBufferSource()
      src.buffer = noise
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 180
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, when)
      gain.gain.exponentialRampToValueAtTime(velocity * 0.7, when + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.07)
      src.connect(filter)
      filter.connect(gain)
      gain.connect(this.master)
      src.start(when)
      src.stop(when + 0.08)
      this.nodes.push(src)
      return
    }
    const voiced = event.harmonic ? freq * 2 : freq
    const seconds = Math.min(2.8, Math.max(event.palmMute ? 0.16 : 0.35, duration + 0.04))
    const samples = renderPluck(ctx.sampleRate, voiced, seconds, {
      decay: event.palmMute ? 0.9 : event.soft ? 0.992 : 0.998,
      body: event.palmMute ? 0.05 : event.harmonic ? 0.1 : 0.22,
      brightness: event.palmMute ? 0.18 : event.harmonic ? 0.95 : event.soft ? 0.4 : 0.72,
    })
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const period = Math.max(2, Math.round(ctx.sampleRate / voiced))
    const tune = voiced / (ctx.sampleRate / period)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = event.palmMute ? 900 : event.tap ? 5200 : event.harmonic ? 6400 : event.soft ? 2400 : 4800
    const gain = ctx.createGain()
    const attack = event.soft ? 0.012 : 0.003
    const peak = Math.max(0.0002, velocity * (event.harmonic ? 0.5 : event.palmMute ? 0.7 : 0.85))
    const releaseAt = when + Math.max(duration, attack + 0.05)
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.exponentialRampToValueAtTime(peak, when + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, releaseAt)
    const endRatio = event.glideToMidi ? event.glideToMidi / midi : 2 ** ((event.bendEnd ?? 0) / 12)
    const startRatio = 2 ** ((event.bendStart ?? 0) / 12)
    src.playbackRate.setValueAtTime(tune * startRatio, when)
    if (event.bendPeak) {
      src.playbackRate.linearRampToValueAtTime(tune * 2 ** (event.bendPeak / 12), when + duration * 0.45)
      src.playbackRate.linearRampToValueAtTime(tune, when + duration * 0.9)
    } else if (startRatio !== 1 || endRatio !== 1) {
      src.playbackRate.linearRampToValueAtTime(tune * endRatio, when + duration * 0.75)
    }
    if (event.vibrato) {
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 5.2
      lfoGain.gain.value = 0.012
      lfo.connect(lfoGain)
      lfoGain.connect(src.playbackRate)
      lfo.start(when)
      lfo.stop(releaseAt)
      this.nodes.push(lfo)
    }
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start(when)
    src.stop(releaseAt + 0.02)
    this.nodes.push(src)
  }

  private frame = (generation: number) => {
    if (generation !== this.generation || !this.playing) return
    const now = performance.now()
    if (now - this.lastEmit > 40) {
      this.lastEmit = now
      const tick = this.currentTick(this.read())
      this.heldTick = tick
      this.onTick(tick, 'playing')
    }
    this.raf = requestAnimationFrame(() => this.frame(generation))
  }

  private stopNodes() {
    const when = this.ctx ? this.ctx.currentTime : 0
    for (const node of this.nodes) {
      try {
        node.stop(when)
      } catch {
        // Already stopped.
      }
    }
    this.nodes = []
    this.scheduled.clear()
  }
}

function measureStart(project: Project, index: number): number {
  return measureStartTicks(project)[index] ?? 0
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export const engine = new PlaybackEngine()
