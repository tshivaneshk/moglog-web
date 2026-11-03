// Celebration & Haptics utility for Moglog Web
// Provides physical vibration feedback on mobile browsers,
// a synthesized 4-note ascending chime via Web Audio API,
// and a lightweight 60fps canvas confetti burst on show completion.

export function triggerHaptic(durationOrPattern: number | number[] = 16): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationOrPattern);
    }
  } catch {
    // Ignore on browsers without Vibration API support
  }
}

export function triggerStepUpHaptic(): void {
  triggerHaptic(22);
}

export function triggerStepDownHaptic(): void {
  triggerHaptic(14);
}

export function triggerCompletionHaptic(): void {
  triggerHaptic([28, 55, 24, 55, 75]);
}

export function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [
      { freq: 1046.5, start: 0.0, duration: 0.14 },  // C6
      { freq: 1318.51, start: 0.09, duration: 0.15 }, // E6
      { freq: 1567.98, start: 0.18, duration: 0.16 }, // G6
      { freq: 2093.0, start: 0.28, duration: 0.36 }   // C7
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);

      gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration + 0.02);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Audio playback blocked or unsupported
  }
}

export function triggerConfettiBlast(): void {
  try {
    if (typeof document === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = document.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '99999';
    document.body.appendChild(canvas);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }
    ctx.scale(dpr, dpr);

    const palette = ['#30D158', '#FFD60A', '#0A84FF', '#FF9F0A', '#BF5AF2', '#FF375F', '#64D2FF'];
    const originX = width * 0.5;
    const originY = height * 0.36;

    const particles = Array.from({ length: 68 }, (_, i) => {
      const angle = (i / 68) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = 260 + Math.random() * 480;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 220,
        size: 6 + Math.random() * 6,
        color: palette[i % palette.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        isCircle: i % 3 === 0
      };
    });

    const startTime = performance.now();
    const durationMs = 1550;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      ctx.clearRect(0, 0, width, height);

      const dt = Math.min(elapsed / 1000, 1.6);
      const gravity = 860;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);

      for (const p of particles) {
        const px = p.x + p.vx * dt * 0.88;
        const py = p.y + p.vy * dt + 0.5 * gravity * dt * dt;
        const rot = p.rotation + p.vRot * dt;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.fillStyle = p.color;
        if (p.isCircle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.35, p.size * 1.3, p.size * 0.7);
        }
        ctx.restore();
      }

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        canvas.remove();
      }
    };

    requestAnimationFrame(step);
  } catch {
    // Ignore canvas errors
  }
}

export function triggerShowCompletionCelebration(): void {
  triggerCompletionHaptic();
  playCompletionChime();
  triggerConfettiBlast();
}
