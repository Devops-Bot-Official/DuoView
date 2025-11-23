import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFlow } from '@/contexts/FlowContext';
import { computeSchedule } from '@/lib/flowMath';
import { cn } from '@/lib/utils';

export const TimelineView = () => {
  const { state, updateNodeDuration, selectNode, centerOnNode } = useFlow();
  const schedule = useMemo(() => computeSchedule(state.flow), [state.flow]);
  const pxPerMin = 4; // scale factor
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerW, setContainerW] = useState(800);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setContainerW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onResizeStart = (id: string, e: React.PointerEvent) => {
    const startX = e.clientX;
    const startDur = state.flow.nodes.find(n => n.id === id)?.durationMin || 1;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const newDur = startDur + Math.round(dx / pxPerMin);
      updateNodeDuration(id, newDur);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selectedId = state.selection.type === 'node' ? state.selection.id : undefined;

  const onRowClick = (id: string) => {
    selectNode(id);
    const graphEl = document.querySelector('[role="application"][aria-label="Graph view"]') as SVGSVGElement | null;
    const container = graphEl?.parentElement as HTMLDivElement | null;
    const w = container?.clientWidth || 800;
    const h = container?.clientHeight || 420;
    centerOnNode(id, w, h);
  };

  return (
    <div ref={containerRef} className="w-full overflow-x-auto p-2">
      <div className="min-w-[600px]">
        {schedule.order.map(id => {
          const start = schedule.startTimes[id] || 0;
          const end = schedule.endTimes[id] || 0;
          const dur = end - start;
          const isCritical = schedule.criticalPath.includes(id);
          return (
            <div key={id} className="flex items-center gap-2 py-2">
              <div className="w-40 text-sm text-muted-foreground truncate" title={state.flow.nodes.find(n => n.id === id)?.title || id}>{state.flow.nodes.find(n => n.id === id)?.title || id}</div>
              <div className="flex-1 relative h-8">
                <div
                  className={cn('absolute top-0 h-8 rounded-md bg-gradient-to-r from-[hsl(var(--gradient-start))] to-[hsl(var(--gradient-end))] shadow-sm', isCritical && 'ring-2 ring-[hsl(var(--accent))] shadow-[0_0_12px_rgba(0,255,255,0.35)]', selectedId === id && 'outline outline-2 outline-[hsl(var(--accent))]')}
                  style={{ left: start * pxPerMin, width: Math.max(8, dur * pxPerMin) }}
                  role="button"
                  aria-label={`Timeline bar for ${id}, duration ${dur} minutes`}
                  onClick={() => onRowClick(id)}
                >
                  <div className="absolute right-0 top-0 h-8 w-2 cursor-ew-resize" aria-label="Resize duration" onPointerDown={(e) => onResizeStart(id, e)} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
