"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Smaller than this, names can't be read: the rest is scrolled to. */
const READABLE = 0.6;
const SMALLEST = 0.2;

/** A chart starts as large as fits. Wider than that, it scrolls inside its box from the middle, where its top is. */
export function ChartView({ label, zoomable = false, children }: { label: string; /** With zoom buttons. */ zoomable?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<HTMLDivElement>(null);

  const zoomTo = (zoom: number) => {
    const [b, c] = [box.current!, chart.current!];
    c.style.zoom = String(Math.min(1.5, Math.max(SMALLEST, zoom)));
    b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2;
  };
  /** How large the whole chart can be and still fit. */
  const fitting = () => {
    const [b, c] = [box.current!, chart.current!];
    c.style.zoom = "1";
    return { across: Math.min(1, b.clientWidth / b.scrollWidth), down: Math.min(1, b.clientHeight / b.scrollHeight) };
  };
  const step = (by: number) => zoomTo(Number(chart.current!.style.zoom || 1) * by);

  // It has no size until its pop-up is open, so the first size it gets is the moment to place it.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (!box.current?.clientWidth) return;
      observer.disconnect();
      zoomTo(Math.max(READABLE, fitting().across));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {zoomable ? (
        <div className="flex items-center justify-end gap-2 border-b border-line px-5 py-2">
          <button type="button" className="btn btn-sm" aria-label="Zoom out" onClick={() => step(0.8)}>
            <Minus aria-hidden size={18} />
          </button>
          <button type="button" className="btn btn-sm" aria-label="Zoom in" onClick={() => step(1.25)}>
            <Plus aria-hidden size={18} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const { across, down } = fitting();
              zoomTo(Math.min(across, down));
            }}
          >
            Fit to screen
          </button>
        </div>
      ) : null}
      <div ref={box} role="region" aria-label={label} tabIndex={0} className="min-h-0 flex-1 overflow-auto bg-page">
        <div ref={chart} className="flex w-max min-w-full flex-col items-center px-3 py-6">
          {children}
        </div>
      </div>
    </div>
  );
}
