import React, { useMemo, useRef, useState } from 'react';

interface MiniMapProps {
  layout: Record<string, { x: number; y: number }>;
  containerW: number;
  containerH: number;
  panX: number;
  panY: number;
  scale: number;
  onPan: (nx: number, ny: number) => void;
}

export const MiniMap = ({ layout, containerW, containerH, panX, panY, scale, onPan }: MiniMapProps) => {
  const width = 100;
  const height = 70;
  const nodes = Object.entries(layout);
  const bounds = useMemo(() => {
    if (!nodes.length) return { minX: 0, minY: 0, maxX: width, maxY: height };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [, p] of nodes) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const pad = 40;
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }, [nodes]);

  const worldW = bounds.maxX - bounds.minX || 200;
  const worldH = bounds.maxY - bounds.minY || 140;
  const sx = width / worldW;
  const sy = height / worldH;

  // Compute viewport rectangle in world coords
  const viewWorldW = containerW / scale;
  const viewWorldH = containerH / scale;
  const viewWorldX = -panX / scale;
  const viewWorldY = -panY / scale;

  const viewX = (viewWorldX - bounds.minX) * sx;
  const viewY = (viewWorldY - bounds.minY) * sy;
  const viewW = viewWorldW * sx;
  const viewH = viewWorldH * sy;

  const draggingRef = useRef<{ dx: number; dy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const onPointerDown = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    draggingRef.current = { dx: mx - viewX, dy: my - viewY };
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || !dragging) return;
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const mx = e.clientX - rect.left - draggingRef.current.dx;
    const my = e.clientY - rect.top - draggingRef.current.dy;
    const nxWorldX = mx / sx + bounds.minX;
    const nxWorldY = my / sy + bounds.minY;
    const nxPanX = -nxWorldX * scale;
    const nxPanY = -nxWorldY * scale;
    onPan(nxPanX, nxPanY);
  };
  const onPointerUp = () => {
    setDragging(false);
    draggingRef.current = null;
  };

  return (
    <div className="absolute bottom-2 right-2 w-[100px] h-[70px] rounded-md border bg-background/70 shadow-sm overflow-hidden" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} aria-label="Mini-map" role="region">
      <svg width={width} height={height}>
        <rect x={0} y={0} width={width} height={height} fill="transparent" />
        {nodes.map(([id, p]) => (
          <rect key={id} x={(p.x - bounds.minX) * sx} y={(p.y - bounds.minY) * sy} width={4} height={4} fill="hsl(var(--primary))" />
        ))}
        <rect x={viewX} y={viewY} width={Math.max(10, viewW)} height={Math.max(10, viewH)} fill="transparent" stroke="hsl(var(--accent))" strokeWidth={1} />
      </svg>
    </div>
  );
};
