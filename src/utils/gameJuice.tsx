import { useEffect, useRef, useState } from 'react';

/* -------------------------------------------------------------------------- */
/*                                 Mute State                                 */
/* -------------------------------------------------------------------------- */

const MUTE_KEY = 'yada_games_muted';
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* ignore */
}
const muteListeners = new Set<(m: boolean) => void>();

export function isSoundMuted(): boolean {
  return muted;
}

export function toggleSoundMute(): boolean {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
  muteListeners.forEach((cb) => cb(muted));
  return muted;
}

export function useSoundMute(): [boolean, () => void] {
  const [m, setM] = useState(muted);
  useEffect(() => {
    const cb = (next: boolean) => setM(next);
    muteListeners.add(cb);
    return () => {
      muteListeners.delete(cb);
    };
  }, []);
  return [m, () => toggleSoundMute()];
}

/* -------------------------------------------------------------------------- */
/*                             Web Audio Synthesizer                          */
/* -------------------------------------------------------------------------- */

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (muted) return null;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.1,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTap() {
  tone(520, 420, 0.045, 'triangle', 0.06);
}

export function playDiceRoll() {
  for (let i = 0; i < 6; i++) {
    const freq = 260 + Math.random() * 240;
    tone(freq, freq * 0.7, 0.045, 'triangle', 0.06, i * 0.055);
  }
}

export function playHop(step = 0) {
  const base = 420 + Math.min(step, 8) * 38;
  tone(base, base * 1.18, 0.07, 'sine', 0.08);
}

export function playCapture() {
  tone(190, 55, 0.18, 'sawtooth', 0.12);
  tone(320, 90, 0.12, 'triangle', 0.09, 0.04);
}

export function playSafe() {
  tone(660, 880, 0.12, 'sine', 0.07);
  tone(990, 1180, 0.18, 'sine', 0.06, 0.07);
}

export function playChessMove() {
  tone(280, 160, 0.065, 'triangle', 0.11);
}

export function playChessCapture() {
  tone(210, 80, 0.11, 'square', 0.08);
  tone(420, 120, 0.08, 'triangle', 0.09);
}

export function playCheck() {
  tone(220, 185, 0.12, 'sawtooth', 0.08);
  tone(220, 165, 0.18, 'sawtooth', 0.09, 0.13);
}

export function playTileClack() {
  tone(780, 340, 0.05, 'triangle', 0.11);
  tone(1120, 520, 0.04, 'sine', 0.05, 0.015);
}

export function playWobble() {
  tone(200, 140, 0.11, 'sine', 0.07);
  tone(155, 115, 0.12, 'sine', 0.06, 0.08);
}

export function playWinFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => {
    tone(f, f, i === notes.length - 1 ? 0.45 : 0.16, 'triangle', 0.1, i * 0.1);
  });
}

/* -------------------------------------------------------------------------- */
/*                             Haptic Vibration                               */
/* -------------------------------------------------------------------------- */

export function triggerHaptic(level: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = level === 'heavy' ? [25, 20, 35] : level === 'medium' ? 18 : 8;
      navigator.vibrate(ms);
    }
  } catch {
    /* ignore */
  }
}

/* -------------------------------------------------------------------------- */
/*                        Canvas 2D Confetti Celebration                      */
/* -------------------------------------------------------------------------- */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  alpha: number;
}

const CONFETTI_COLORS = ['#FFDC93', '#E9C47E', '#70C3A1', '#E07A6B', '#FAF0DE', '#F59E0B'];

export function ConfettiOverlay({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = (canvas.width = window.innerWidth);
    const height = (canvas.height = window.innerHeight);

    const particles: Particle[] = Array.from({ length: 90 }, () => ({
      x: width * (0.2 + Math.random() * 0.6),
      y: height * (0.15 + Math.random() * 0.2),
      vx: (Math.random() - 0.5) * 11,
      vy: -6 - Math.random() * 8,
      size: 6 + Math.random() * 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      alpha: 1,
    }));

    let rafId = 0;
    let frame = 0;

    const tick = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);
      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.vx *= 0.99;
        p.rotation += p.vRot;
        if (frame > 55) p.alpha -= 0.018;
        if (p.alpha <= 0 || p.y > height + 30) continue;
        alive += 1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  if (!active) return null;
  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />;
}
