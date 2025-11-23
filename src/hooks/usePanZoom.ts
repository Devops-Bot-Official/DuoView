import { useCallback, useRef, useState } from 'react';

interface PanZoom {
  x: number;
  y: number;
  scale: number;
}

export function usePanZoom(initial: PanZoom = { x: 0, y: 0, scale: 1 }) {
  const [pz, setPz] = useState<PanZoom>(initial);
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);

  const setContainer = useCallback((el: HTMLElement | null) => {
    containerRef.current = el;
  }, []);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = -e.deltaY;
    const factor = delta > 0 ? 1.1 : 0.9;
    const newScale = Math.max(0.2, Math.min(2, pz.scale * factor));
    if (!containerRef.current) {
      setPz(s => ({ ...s, scale: newScale }));
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    // Zoom to cursor: adjust pan so that the point under cursor remains under cursor
    const wx = (cx - pz.x) / pz.scale;
    const wy = (cy - pz.y) / pz.scale;
    const nx = cx - wx * newScale;
    const ny = cy - wy * newScale;
    setPz({ x: nx, y: ny, scale: newScale });
  }, [pz]);

  const onBgPointerDown = useCallback((e: React.PointerEvent) => {
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    draggingRef.current = { startX: e.clientX, startY: e.clientY, origX: pz.x, origY: pz.y };
  }, [pz]);

  const onBgPointerMove = useCallback((e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    setPz(s => ({ ...s, x: draggingRef.current!.origX + dx, y: draggingRef.current!.origY + dy }));
  }, []);

  const onBgPointerUp = useCallback((e: React.PointerEvent) => {
    const target = e.currentTarget as HTMLElement;
    try { target.releasePointerCapture(e.pointerId); } catch {}
    draggingRef.current = null;
  }, []);

  const centerOnWorldPoint = useCallback((wx: number, wy: number, containerW: number, containerH: number) => {
    const nx = containerW / 2 - wx * pz.scale;
    const ny = containerH / 2 - wy * pz.scale;
    setPz(s => ({ ...s, x: nx, y: ny }));
  }, [pz.scale]);

  return { pz, setPz, onWheel, onBgPointerDown, onBgPointerMove, onBgPointerUp, centerOnWorldPoint, setContainer };
}
