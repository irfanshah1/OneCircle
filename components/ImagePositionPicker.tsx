'use client';

import React, { useRef } from 'react';

interface Props {
  src: string;
  posX: number;
  posY: number;
  onChange: (x: number, y: number) => void;
  height?: number;
  rounded?: boolean;
}

/** Click or drag anywhere on the preview to set the crop focal point. */
export function ImagePositionPicker({ src, posX, posY, onChange, height = 140, rounded = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const setFromEvent = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((clientY - rect.top) / rect.height) * 100));
    onChange(Math.round(x), Math.round(y));
  };

  return (
    <div
      ref={ref}
      onMouseDown={(e) => {
        dragging.current = true;
        setFromEvent(e.clientX, e.clientY);
      }}
      onMouseMove={(e) => {
        if (dragging.current) setFromEvent(e.clientX, e.clientY);
      }}
      onMouseUp={() => (dragging.current = false)}
      onMouseLeave={() => (dragging.current = false)}
      onTouchStart={(e) => setFromEvent(e.touches[0].clientX, e.touches[0].clientY)}
      onTouchMove={(e) => setFromEvent(e.touches[0].clientX, e.touches[0].clientY)}
      className="relative w-full overflow-hidden cursor-crosshair select-none"
      style={{
        height,
        borderRadius: rounded ? '9999px' : 8,
        background: 'var(--oc-line)',
      }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="w-full h-full object-cover pointer-events-none"
        style={{ objectPosition: `${posX}% ${posY}%` }}
      />
      <div
        className="absolute w-3 h-3 rounded-full pointer-events-none"
        style={{
          left: `calc(${posX}% - 6px)`,
          top: `calc(${posY}% - 6px)`,
          background: 'var(--oc-violet)',
          border: '2px solid white',
          boxShadow: '0 0 0 1px rgba(0,0,0,0.3)',
        }}
      />
      <div className="absolute bottom-1 right-1 text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-white">
        Click to reposition
      </div>
    </div>
  );
}
