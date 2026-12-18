"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

type Props = {
  /** Live level source (0–1). Omit for an ambient idle wave. */
  getLevel?: () => number;
  /** React to the pointer (landing hero). */
  interactive?: boolean;
  bars?: number;
  /** Bar colour: a theme token such as "--foreground", or any CSS colour. Defaults to "--ember". */
  color?: string;
  className?: string;
};

/** Canvas bar waveform, mirrored around the centre line. Runs at display refresh rate. */
export function Waveform({ getLevel, interactive, bars = 64, color, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const levelRef = useRef(getLevel);
  const fillRef = useRef("");
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    levelRef.current = getLevel;
  });
  // Resolve the token now and again on every theme switch: the canvas can't read CSS variables itself.
  useEffect(() => {
    const c = color ?? "--ember";
    fillRef.current = c.startsWith("--") ? getComputedStyle(canvasRef.current!).getPropertyValue(c).trim() || "#f97316" : c;
  }, [color, resolvedTheme]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const g = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, smooth = 0;
    let pointer: number | null = null; // 0–1 x position
    const heights = new Float32Array(bars);

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer = (e.clientX - r.left) / r.width;
    };
    const onLeave = () => (pointer = null);
    if (interactive) {
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerleave", onLeave);
    }

    const draw = (t: number) => {
      const live = levelRef.current?.() ?? 0;
      smooth += ((levelRef.current ? live : 0.32) - smooth) * 0.18;
      g.clearRect(0, 0, w, h);
      const gap = w / bars;
      const bw = Math.max(2, gap * 0.42);
      for (let i = 0; i < bars; i++) {
        const x = i / (bars - 1);
        const centre = Math.exp(-((x - 0.5) ** 2) / 0.09); // louder in the middle
        const wave = 0.55 + 0.45 * Math.sin(t / 380 + i * 0.55) * Math.sin(t / 910 + i * 0.21);
        const hover = pointer === null ? 0 : Math.exp(-((x - pointer) ** 2) / 0.006) * 0.75;
        const target = 0.04 + Math.min(1, smooth * 1.6 * centre * wave + hover);
        heights[i] += (target - heights[i]) * (reduce ? 1 : 0.25);
        const bh = Math.max(bw, heights[i] * h * 0.92);
        g.globalAlpha = 0.28 + 0.72 * Math.min(1, heights[i] * 1.6);
        g.fillStyle = fillRef.current;
        g.beginPath();
        g.roundRect(i * gap + (gap - bw) / 2, (h - bh) / 2, bw, bh, bw / 2);
        g.fill();
      }
      if (!reduce || levelRef.current) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [bars, interactive]);

  return <canvas ref={canvasRef} aria-hidden className={cn("block h-full w-full", className)} />;
}
