/* The front doors and the air on either side of them. The doors are recordings of a wooden door (Kenney, CC0), slowed and set in a stone hall;
   the quiet of the room is a recording too (leonelmail on Freesound, CC0); the breeze is made here. */
const AT = import.meta.env.BASE_URL + 'arrival/'
export class DoorSound {
  private c: AudioContext | null = null; private out!: GainNode; private air!: GainNode; private room!: GainNode; private clips: Record<string, Promise<AudioBuffer>> = {}; private playing: AudioBufferSourceNode[] = []; on = true
  /** Browsers only allow sound after a click or a key, so this is called from one. */
  wake() {
    if (!this.on) return; if (this.c) { void this.c.resume(); return } try {
      const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.connect(c.destination); this.air = c.createGain(); this.room = c.createGain(); this.air.gain.value = this.room.gain.value = 0; this.air.connect(this.out); this.room.connect(this.out)
      for (const n of ['open', 'close', 'room']) { this.clips[n] = fetch(`${AT}${n}.mp3`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)); this.clips[n].catch(() => { }) }
      void this.clips.room.then(b => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.room); s.start() }).catch(() => { })
      const n = c.sampleRate * 7, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < n; i++) { q = 0.985 * q + 0.015 * (Math.random() * 2 - 1); d[i] = q * 6 }
      for (const [f, g, rate] of [[420, 0.5, 0.11], [2600, 0.16, 0.19]]) { const s = c.createBufferSource(), F = c.createBiquadFilter(), G = c.createGain(), w = c.createOscillator(), W = c.createGain(); s.buffer = b; s.loop = true; F.type = f > 1000 ? 'bandpass' : 'lowpass'; F.frequency.value = f; F.Q.value = 0.5; G.gain.value = g; w.frequency.value = rate; W.gain.value = g * 0.55; w.connect(W); W.connect(G.gain); s.connect(F); F.connect(G); G.connect(this.air); s.start(0, Math.random() * 5); w.start() } // leaves, coming and going
    } catch { this.c = null }
  }
  /** Out of doors and indoors, each from 0 to 1. */
  around(air: number, room: number) { const c = this.c; if (!c) return; const t = c.currentTime; this.air.gain.setTargetAtTime(this.on ? air * 0.16 : 0, t, 0.5); this.room.gain.setTargetAtTime(this.on ? room * 0.2 : 0, t, 0.7) }
  /** The doors, taking `secs`; duller when they are heard from the other side. */
  door(what: 'open' | 'close', volume: number, late = 0) { const c = this.c; if (!c || !this.on) return; const at = c.currentTime + late; void this.clips[what]?.then(b => { if (!this.on || c.currentTime > at + 1) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = volume; s.connect(g); g.connect(this.out); s.start(Math.max(at, c.currentTime)); this.playing.push(s); s.onended = () => { this.playing = this.playing.filter(q => q !== s) } }).catch(() => { }) }
  hush() { for (const s of this.playing) try { s.stop() } catch { /* over already */ } this.playing = []; this.around(0, 0) }
  set(v: boolean) { this.on = v; if (!v) this.hush() }
  dispose() { void this.c?.close(); this.c = null }
}
