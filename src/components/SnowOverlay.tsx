import { useEffect, useRef } from 'react';

interface SnowOverlayProps {
  paused: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  wobble: number;
  phase: number;
  kind: 'dot' | 'star';
  color: string;
}

const COLORS = [
  'rgba(255, 255, 255, 0.72)',
  'rgba(244, 169, 223, 0.42)',
  'rgba(201, 245, 220, 0.42)',
  'rgba(255, 200, 59, 0.45)',
];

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

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = Math.min(44, Math.max(22, Math.floor(width / 36)));
    const flakes: Flake[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: i % 5 === 0 ? 4.5 + Math.random() * 2.5 : 2 + Math.random() * 2.6,
      vy: 0.35 + Math.random() * 0.7,
      vx: -0.15 + Math.random() * 0.3,
      wobble: 0.008 + Math.random() * 0.012,
      phase: Math.random() * Math.PI * 2,
      kind: i % 6 === 0 ? 'star' : 'dot',
      color: COLORS[i % COLORS.length],
    }));

    const drawFourPointStar = (x: number, y: number, r: number) => {
      ctx.beginPath();
      const inner = r * 0.28;
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const dist = i % 2 === 0 ? r : inner;
        const px = x + Math.cos(angle) * dist;
        const py = y + Math.sin(angle) * dist;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.phase += f.wobble;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.phase) * 0.28;

        if (f.y > height + 12) {
          f.y = -12;
          f.x = Math.random() * width;
        }
        if (f.x > width + 12) f.x = -12;
        if (f.x < -12) f.x = width + 12;

        ctx.fillStyle = f.color;
        if (f.kind === 'star') {
          drawFourPointStar(f.x, f.y, f.r);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onMotionChange = () => {
      if (motionQuery.matches) {
        window.cancelAnimationFrame(rafId);
        ctx.clearRect(0, 0, width, height);
      } else {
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
