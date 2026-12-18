// ---------------------------------------------------------------------------
// Suoni procedurali (pp. 35-36, Preferences → Sound): nessun asset esterno,
// tutto generato con WebAudio (musica, ambiente, effetti) e regolato dalle
// preferenze del giocatore. Senza WebAudio (test, server) non fa nulla.
// ---------------------------------------------------------------------------
import type { Prefs } from '@/game/prefs';

export type SoundEffect = 'click' | 'build' | 'notice' | 'error' | 'disaster' | 'siren';

interface Rig {
  ctx: AudioContext;
  master: GainNode;
  musicGain: GainNode;
  ambientGain: GainNode;
  fxGain: GainNode;
  musicStarted: boolean;
  ambientStarted: boolean;
}

type AudioCtor = new () => AudioContext;

let rig: Rig | null = null;
let prefsNow: Prefs | null = null;

function audioCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ensure(): Rig | null {
  if (rig) return rig;
  const Ctor = audioCtor();
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0;
    const fxGain = ctx.createGain();
    fxGain.gain.value = 1;
    musicGain.connect(master);
    ambientGain.connect(master);
    fxGain.connect(master);
    rig = { ctx, master, musicGain, ambientGain, fxGain, musicStarted: false, ambientStarted: false };
    return rig;
  } catch {
    return null;
  }
}

/** Musica: un accordo lento di tre voci con un filtro basso e un respiro (LFO). */
function startMusic(r: Rig) {
  if (r.musicStarted) return;
  r.musicStarted = true;
  try {
    const t = r.ctx.currentTime;
    const filter = r.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    filter.Q.value = 0.4;
    filter.connect(r.musicGain);
    const freqs = [110, 164.81, 220];
    for (let k = 0; k < freqs.length; k++) {
      const osc = r.ctx.createOscillator();
      osc.type = k === 1 ? 'triangle' : 'sine';
      osc.frequency.value = freqs[k];
      osc.detune.value = (k - 1) * 7;
      const g = r.ctx.createGain();
      g.gain.value = 0.16;
      const lfo = r.ctx.createOscillator();
      lfo.frequency.value = 0.05 + k * 0.017;
      const lfoGain = r.ctx.createGain();
      lfoGain.gain.value = 0.07;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      lfo.start(t);
    }
  } catch { /* audio non disponibile */ }
}

/** Ambiente: rumore bruno morbido (acqua e vento) in loop, filtrato. */
function startAmbient(r: Rig) {
  if (r.ambientStarted) return;
  r.ambientStarted = true;
  try {
    const len = Math.floor(r.ctx.sampleRate * 2);
    const buf = r.ctx.createBuffer(1, len, r.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, last * 3.2));
    }
    const src = r.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = r.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = r.ctx.createGain();
    g.gain.value = 0.5;
    src.connect(filter);
    filter.connect(g);
    g.connect(r.ambientGain);
    src.start();
  } catch { /* audio non disponibile */ }
}

/** Effetti brevi: clic, costruzione, avviso, errore, disastro. */
export function playEffect(kind: SoundEffect): void {
  if (prefsNow && !prefsNow.sound.effects) return;
  const r = ensure();
  if (!r) return;
  try {
    if (r.ctx.state === 'suspended') void r.ctx.resume();
    const t = r.ctx.currentTime;
    const osc = r.ctx.createOscillator();
    const g = r.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    if (kind === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      osc.stop(t + 0.09);
    } else if (kind === 'build') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.16);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.stop(t + 0.22);
    } else if (kind === 'notice') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.setValueAtTime(880, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.stop(t + 0.2);
    } else if (kind === 'error') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(170, t);
      osc.frequency.exponentialRampToValueAtTime(120, t + 0.16);
      g.gain.exponentialRampToValueAtTime(0.045, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.stop(t + 0.2);
    } else if (kind === 'siren') {
      // sirena d'allarme: due ululati che salgono e scendono
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.linearRampToValueAtTime(820, t + 0.22);
      osc.frequency.linearRampToValueAtTime(520, t + 0.44);
      osc.frequency.linearRampToValueAtTime(820, t + 0.66);
      osc.frequency.linearRampToValueAtTime(520, t + 0.88);
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.stop(t + 0.92);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.stop(t + 0.58);
    }
    osc.connect(g);
    g.connect(r.fxGain);
    osc.start(t);
  } catch { /* audio non disponibile */ }
}

/** Applica le preferenze all'audio: volume, musica, ambiente, effetti. */
export function syncAudio(prefs: Prefs): void {
  prefsNow = prefs;
  const r = ensure();
  if (!r) return;
  try {
    const t = r.ctx.currentTime;
    const vol = Math.max(0, Math.min(100, prefs.sound.volume)) / 100;
    r.master.gain.setTargetAtTime(vol * 0.5, t, 0.08);
    r.fxGain.gain.setTargetAtTime(prefs.sound.effects ? 1 : 0.0001, t, 0.05);
    r.musicGain.gain.setTargetAtTime(prefs.sound.music ? 0.22 : 0.0001, t, 0.4);
    r.ambientGain.gain.setTargetAtTime(prefs.sound.ambient ? 0.28 : 0.0001, t, 0.4);
    if (prefs.sound.music) startMusic(r);
    if (prefs.sound.ambient) startAmbient(r);
    if (vol > 0 && r.ctx.state === 'suspended') void r.ctx.resume();
  } catch { /* audio non disponibile */ }
}

/** Chiude il contesto audio (uscita dalla città). */
export function stopAudio(): void {
  const r = rig;
  rig = null;
  if (!r) return;
  try { void r.ctx.close(); } catch { /* già chiuso */ }
}
