import { MapId } from '../shared/types';

/**
 * Procedural 3D Spatial Web Audio API Engine for NIGHTFALL: OXIRGI SIGNAL
 * Zero external MP3 dependencies — all ambience, footsteps, scares, and FX
 * are synthesized in real time with distance attenuation & stereo panning.
 */
export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private masterVolume = 0.85;
  private muted = false;
  private lastHeartbeat = 0;

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.28;
      this.ambientGain.connect(this.masterGain);

      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  setVolume(vol: number, muted: boolean) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  startAmbience(mapId: MapId) {
    this.unlock();
    this.stopAmbience();
    if (!this.ctx || !this.ambientGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;

    // Low eerie drone bed
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = mapId === 'poolrooms' ? 52 : mapId === 'underground_bunker' ? 42 : 36;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = mapId === 'poolrooms' ? 140 : 95;
    const g = this.ctx.createGain();
    g.gain.value = 0.22;
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.ambientGain);
    osc.start(now);

    // Filtered noise for wind / water echo / industrial air
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = mapId === 'dark_forest' || mapId === 'abandoned_village' ? 'bandpass' : 'lowpass';
    filter.frequency.value = mapId === 'poolrooms' ? 480 : mapId === 'dark_forest' ? 260 : 180;
    filter.Q.value = mapId === 'poolrooms' ? 2.5 : 1.2;

    const nGain = this.ctx.createGain();
    nGain.gain.value = mapId === 'poolrooms' ? 0.16 : 0.28;

    // Slow LFO breathing on wind/water
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = mapId === 'poolrooms' ? 120 : 85;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ambientGain);
    src.start(now);

    this.ambientNodes.push(osc, lp, g, src, filter, nGain, lfo, lfoGain);
  }

  stopAmbience() {
    for (const node of this.ambientNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.ambientNodes = [];
  }

  private createSpatialGain(
    sourceX: number,
    sourceZ: number,
    listenerX: number,
    listenerZ: number,
    listenerYaw: number,
    maxDist = 36,
  ): { panner: StereoPannerNode; gain: GainNode } | null {
    if (!this.ctx || !this.masterGain) return null;
    const dx = sourceX - listenerX;
    const dz = sourceZ - listenerZ;
    const dist = Math.hypot(dx, dz);
    const att = Math.max(0.02, 1 - dist / maxDist);

    const rightX = Math.cos(listenerYaw);
    const rightZ = -Math.sin(listenerYaw);
    const pan = dist > 0.01 ? Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / dist)) : 0;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = pan;
    const gain = this.ctx.createGain();
    gain.gain.value = att * att;
    panner.connect(gain);
    gain.connect(this.masterGain);
    return { panner, gain };
  }

  playFootstep(surface: 'dirt' | 'concrete' | 'water' | 'wood', sprint: boolean) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'water' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      surface === 'water' ? 920 : surface === 'concrete' ? 420 : surface === 'wood' ? 280 : 210;
    filter.Q.value = surface === 'water' ? 1.8 : 0.8;

    const gain = this.ctx.createGain();
    const vol = sprint ? 0.24 : 0.13;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'water' ? 0.19 : 0.11));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.22);
  }

  playFlashlightClick(on: boolean) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1100 : 720, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 420 : 240, now + 0.04);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playPickup() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playDoorCreak() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(210, now + 0.28);
    osc.frequency.linearRampToValueAtTime(115, now + 0.55);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  playGeneratorStart() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(48, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.9);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  playSpatialScare(
    kind: 'scream' | 'whisper' | 'door_bang' | 'blackout' | 'imitator_call' | 'jumpscare',
    sx: number,
    sz: number,
    lx: number,
    lz: number,
    lyaw: number,
  ) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spatial =
      kind === 'jumpscare' || kind === 'blackout'
        ? null
        : this.createSpatialGain(sx, sz, lx, lz, lyaw, 42);
    const dest = spatial ? spatial.panner : this.masterGain;

    if (kind === 'jumpscare') {
      // Brutal layered horror sting
      [110, 155, 290, 440, 622].forEach((f, idx) => {
        const osc = this.ctx!.createOscillator();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + 0.95);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
        osc.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 1.05);
      });
      return;
    }

    if (kind === 'door_bang') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.65, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.44);
      return;
    }

    if (kind === 'scream' || kind === 'imitator_call') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'imitator_call' ? 390 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(
        kind === 'imitator_call' ? 280 : 195,
        now + 1.1,
      );
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'imitator_call' ? 620 : 1100;
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.42, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.18);
      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 1.2);
      return;
    }

    if (kind === 'whisper' && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.linearRampToValueAtTime(950, now + 0.9);
      bp.Q.value = 6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(now, 0, 1.05);
      return;
    }

    if (kind === 'blackout') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.8);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.38, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.92);
    }
  }

  updateHeartbeat(danger01: number, nowMs: number) {
    if (!this.ctx || !this.masterGain || this.muted || danger01 < 0.15) return;
    const interval = 1050 - danger01 * 560; // Faster as monster closes in
    if (nowMs - this.lastHeartbeat < interval) return;
    this.lastHeartbeat = nowMs;

    const now = this.ctx.currentTime;
    const beat = (offset: number, vol: number) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(66, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.11);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(vol * danger01, now + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    };
    beat(0, 0.34);
    beat(0.18, 0.2);
  }

  dispose() {
    this.stopAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
