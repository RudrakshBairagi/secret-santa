import { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  triggerKey: number;
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  shape: 'star' | 'ribbon';
  life: number;
}

const PALETTE = ['#FFC83B', '#F4A9DF', '#C9F5DC', '#4578CA', '#FFFFFF', '#111111'];

export function ConfettiBurst({ triggerKey }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originX = width * 0.5;
    const originY = height * 0.42;

    const pieces: Piece[] = Array.from({ length: 58 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 58 + (Math.random() - 0.5) * 0.25;
      const speed = 3.5 + Math.random() * 8.5;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.6,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        color: PALETTE[i % PALETTE.length],
        shape: i % 3 === 0 ? 'star' : 'ribbon',
        life: 1,
      };
    });

    let rafId = 0;
    const step = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.vx *= 0.985;
        p.rot += p.vrot;
        p.life -= 0.014;
        if (p.life <= 0) continue;
        alive++;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.5;

        if (p.shape === 'star') {
          ctx.beginPath();
          const inner = p.size * 0.34;
          for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI) / 4;
            const r = j % 2 === 0 ? p.size : inner;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (j === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(-p.size * 0.7, -p.size * 0.3, p.size * 1.4, p.size * 0.6);
          ctx.strokeRect(-p.size * 0.7, -p.size * 0.3, p.size * 1.4, p.size * 0.6);
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafId = window.requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerKey]);

  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />;
}
