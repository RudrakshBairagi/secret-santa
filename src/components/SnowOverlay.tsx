import { useEffect, useRef } from 'react';

interface SnowOverlayProps {
  paused: boolean;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vy: number;
  drift: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  rot: number;
  vrot: number;
  alpha: number;
  layer: 0 | 1 | 2; // 0: distant specks, 1: soft flakes, 2: crystalline 6-arm snow
}

/**
 * Natural 3-layer drifting snowfall canvas. Uses cool frost/ice-white gradients
 * and delicate 6-pointed crystals so flakes stay visible on warm ivory paper
 * as well as dark evening banners without any bright confetti colors.
 */
export function SnowOverlay({ paused }: SnowOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches || paused) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const createFlake = (scatterY: boolean): Snowflake => {
      const roll = Math.random();
      const layer: 0 | 1 | 2 = roll < 0.56 ? 0 : roll < 0.88 ? 1 : 2;

      if (layer === 0) {
        return {
          x: Math.random() * width,
          y: scatterY ? Math.random() * height : -12,
          r: 1.2 + Math.random() * 1.1,
          vy: 18 + Math.random() * 16,
          drift: -6 + Math.random() * 12,
          swayAmp: 8 + Math.random() * 10,
          swayFreq: 0.35 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vrot: 0,
          alpha: 0.36 + Math.random() * 0.28,
          layer,
        };
      }
      if (layer === 1) {
        return {
          x: Math.random() * width,
          y: scatterY ? Math.random() * height : -16,
          r: 2.6 + Math.random() * 2.1,
          vy: 30 + Math.random() * 22,
          drift: -9 + Math.random() * 18,
          swayAmp: 14 + Math.random() * 16,
          swayFreq: 0.5 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vrot: 0,
          alpha: 0.55 + Math.random() * 0.3,
          layer,
        };
      }
      return {
        x: Math.random() * width,
        y: scatterY ? Math.random() * height : -24,
        r: 4.8 + Math.random() * 3.2,
        vy: 38 + Math.random() * 24,
        drift: -10 + Math.random() * 20,
        swayAmp: 18 + Math.random() * 18,
        swayFreq: 0.45 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.55,
        alpha: 0.62 + Math.random() * 0.28,
        layer,
      };
    };

    const count = Math.min(110, Math.max(52, Math.floor(width / 15)));
    const flakes: Snowflake[] = Array.from({ length: count }, () => createFlake(true));

    const drawCrystal = (x: number, y: number, r: number, rot: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.lineCap = 'round';

      const strokeSixArms = (color: string, lineW: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineW;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          ctx.moveTo(0, 0);
          ctx.lineTo(ca * r, sa * r);

          // Fine side branches
          const bDist = r * 0.58;
          const bLen = r * 0.3;
          const bx = ca * bDist;
          const by = sa * bDist;
          const a1 = a + Math.PI / 5;
          const a2 = a - Math.PI / 5;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a1) * bLen, by + Math.sin(a1) * bLen);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a2) * bLen, by + Math.sin(a2) * bLen);
        }
        ctx.stroke();
      };

      // Whisper-soft frost halo so white crystals remain crisp against warm cream paper
      strokeSixArms(`rgba(155, 178, 206, ${alpha * 0.42})`, 2.0);
      strokeSixArms(`rgba(255, 255, 255, ${alpha * 0.96})`, 1.05);
      ctx.restore();
    };

    const drawSoftFlake = (f: Snowflake) => {
      // Soft radial snow puff with cool frost edge
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, f.alpha * 1.05)})`);
      grad.addColorStop(0.55, `rgba(232, 241, 252, ${f.alpha * 0.72})`);
      grad.addColorStop(1, 'rgba(170, 194, 222, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle cool glint so distant specks also read delicately on cream
      ctx.fillStyle = `rgba(174, 195, 219, ${f.alpha * 0.28})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, Math.max(0.9, f.r * 0.45), 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const wind = Math.sin(now * 0.00028) * 14 + Math.sin(now * 0.00011) * 8;

      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += f.swayFreq * dt;
        f.y += f.vy * dt;
        const depthWind = f.layer === 0 ? 0.35 : f.layer === 1 ? 0.7 : 1.0;
        f.x += (f.drift + wind * depthWind + Math.sin(f.phase) * f.swayAmp) * dt;
        if (f.layer === 2) f.rot += f.vrot * dt;

        if (f.y > height + 26) {
          flakes[i] = createFlake(false);
          continue;
        }
        if (f.x > width + 26) f.x = -24;
        if (f.x < -26) f.x = width + 24;

        if (f.layer === 2) {
          drawCrystal(f.x, f.y, f.r, f.rot, f.alpha);
        } else {
          drawSoftFlake(f);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const onMotionChange = () => {
      if (motionQuery.matches) {
        window.cancelAnimationFrame(rafId);
        ctx.clearRect(0, 0, width, height);
      } else {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('resize', resize);
    motionQuery.addEventListener('change', onMotionChange);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      className="snow-canvas"
      aria-hidden="true"
    />
  );
}
