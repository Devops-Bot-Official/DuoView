import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFlow } from '@/contexts/FlowContext';
import { Flow, Edge } from '@/types/flow';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import { MiniMap } from './MiniMap';
import { clampDuration } from '@/lib/flowMath';
import { toast } from 'sonner';

const NODE_W = 160;
const NODE_H = 86;
const PORT_R = 5;

function NodeCard({ id, title, x, y, duration, selected, onMove, onSelect, onTitleEdit, onConnectStart }: {
  id: string;
  title: string;
  x: number;
  y: number;
  duration: number;
  selected: boolean;
  onMove: (x: number, y: number, pushHistory?: boolean) => void;
  onSelect: () => void;
  onTitleEdit: (newTitle: string) => void;
  onConnectStart: (fromId: string, kind: 'out' | 'in', e: React.PointerEvent) => void;
}) {
  const [drag, setDrag] = useState<{ start: { x: number; y: number }; orig: { x: number; y: number } } | null>(null);
  const [editing, setEditing] = useState(false);

  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    setDrag({ start: { x: e.clientX, y: e.clientY }, orig: { x, y } });
    onSelect();
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.start.x;
    const dy = e.clientY - drag.start.y;
    onMove(drag.orig.x + dx, drag.orig.y + dy, false);
  };
  const onUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (drag) onMove(x, y, true);
    setDrag(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!selected) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete'].includes(e.key)) e.preventDefault();
    const step = e.shiftKey ? 8 : 1;
    if (e.key === 'ArrowUp') onMove(x, y - step, true);
    if (e.key === 'ArrowDown') onMove(x, y + step, true);
    if (e.key === 'ArrowLeft') onMove(x - step, y, true);
    if (e.key === 'ArrowRight') onMove(x + step, y, true);
  };

  const borderClass = selected ? 'ring-1 ring-offset-1 ring-[hsl(var(--accent))] shadow-md' : 'shadow-sm';
  const long = title.length > 24;

  return (
    <g transform={`translate(${x},${y})`}>
      <foreignObject x={-NODE_W / 2} y={-NODE_H / 2} width={NODE_W} height={NODE_H} >
        <div
          role="button"
          aria-label={`Node ${title}, duration ${duration} minutes`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
          className={`select-none rounded-xl bg-card/70 backdrop-blur supports-[backdrop-filter]:bg-card/60 border border-border ${borderClass} p-2 flex flex-col gap-1`}
        >
          <div className="flex items-center justify-between">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className={`text-sm font-medium truncate max-w-[110px] ${selected ? 'text-foreground' : 'text-muted-foreground'}`} onDoubleClick={() => setEditing(true)}>
                    {title}
                  </div>
                </TooltipTrigger>
                {long && <TooltipContent>{title}</TooltipContent>}
              </Tooltip>
            </TooltipProvider>
            <div className="text-xs px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground">{clampDuration(duration)}m</div>
          </div>
          {editing && (
            <Input autoFocus defaultValue={title} onBlur={(e) => { setEditing(false); onTitleEdit(e.target.value); }} onKeyDown={(e) => {
              if (e.key === 'Enter') { setEditing(false); onTitleEdit((e.target as HTMLInputElement).value); }
              if (e.key === 'Escape') setEditing(false);
            }} />
          )}
          {/* Ports */}
          <div className="absolute left-1 top-1/2 -translate-y-1/2" onPointerDown={(e) => onConnectStart(id, 'in', e)}>
            <div className="w-3 h-3 bg-muted-foreground/70 rounded-full" aria-label={`Input port of ${title}`} />
          </div>
          <div className="absolute right-1 top-1/2 -translate-y-1/2" onPointerDown={(e) => onConnectStart(id, 'out', e)}>
            <div className="w-3 h-3 bg-primary rounded-full" aria-label={`Output port of ${title}`} />
          </div>
        </div>
      </foreignObject>
    </g>
  );
}

export const GraphView = () => {
  const { state, moveNode, selectNode, selectEdge, tryAddEdge, deleteSelected, setPanZoom } = useFlow();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({ w: 800, h: 400 });
  const [connecting, setConnecting] = useState<{ from?: string; to?: string; start?: { x: number; y: number } } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setContainerSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = -e.deltaY;
    const factor = delta > 0 ? 1.1 : 0.9;
    const newScale = Math.max(0.2, Math.min(2, state.panZoom.scale * factor));
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const wx = (cx - state.panZoom.x) / state.panZoom.scale;
    const wy = (cy - state.panZoom.y) / state.panZoom.scale;
    const nx = cx - wx * newScale;
    const ny = cy - wy * newScale;
    setPanZoom({ x: nx, y: ny, scale: newScale });
  };

  const [dragPan, setDragPan] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const onBgDown = (e: React.PointerEvent) => {
    const svg = e.currentTarget as SVGSVGElement;
    svg.setPointerCapture(e.pointerId);
    setDragPan({ startX: e.clientX, startY: e.clientY, origX: state.panZoom.x, origY: state.panZoom.y });
  };
  const onBgMove = (e: React.PointerEvent) => {
    if (!dragPan) return;
    const dx = e.clientX - dragPan.startX;
    const dy = e.clientY - dragPan.startY;
    setPanZoom({ ...state.panZoom, x: dragPan.origX + dx, y: dragPan.origY + dy });
  };
  const onBgUp = (e: React.PointerEvent) => {
    const svg = e.currentTarget as SVGSVGElement;
    try { svg.releasePointerCapture(e.pointerId); } catch {}
    setDragPan(null);
  };

  const onConnectStart = (fromId: string, kind: 'out' | 'in', e: React.PointerEvent) => {
    e.stopPropagation();
    const pos = state.layout[fromId];
    if (!pos) return;
    const x = pos.x + (kind === 'out' ? NODE_W / 2 : -NODE_W / 2);
    const y = pos.y;
    setConnecting(kind === 'out' ? { from: fromId, start: { x, y } } : { to: fromId, start: { x, y } });
  };
  const onMouseMoveConnecting = (e: React.MouseEvent) => {
    if (!connecting) return;
  };
  const onDropOnPort = (targetId: string, kind: 'in' | 'out') => {
    if (!connecting) return;
    if (connecting.from && kind === 'in') tryAddEdge(connecting.from, targetId);
    else if (connecting.to && kind === 'out') tryAddEdge(targetId, connecting.to);
    setConnecting(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Delete') {
        e.preventDefault();
        deleteSelected();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        const undoBtn = document.querySelector('[aria-label="Undo (Ctrl+Z)"]') as HTMLButtonElement | null;
        undoBtn?.click();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        const redoBtn = document.querySelector('[aria-label="Redo (Ctrl+Y)"]') as HTMLButtonElement | null;
        redoBtn?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteSelected]);

  const gridStep = 32;

  const edges = state.flow.edges;
  const nodesById = useMemo(() => Object.fromEntries(state.flow.nodes.map(n => [n.id, n])), [state.flow.nodes]);

  const pathForEdge = (e: Edge) => {
    const a = state.layout[e.from];
    const b = state.layout[e.to];
    if (!a || !b) return '';
    const x1 = a.x + NODE_W / 2;
    const y1 = a.y;
    const x2 = b.x - NODE_W / 2;
    const y2 = b.y;
    const midX = (x1 + x2) / 2;
    return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
  };

  return (
    <div ref={containerRef} className="relative w-full h-[420px] border-b">
      <svg ref={svgRef} className="w-full h-full touch-pan-y" onWheel={onWheel} onPointerDown={onBgDown} onPointerMove={onBgMove} onPointerUp={onBgUp} role="application" aria-label="Graph view">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="hsl(var(--primary))" />
          </marker>
        </defs>
        <g transform={`translate(${state.panZoom.x},${state.panZoom.y}) scale(${state.panZoom.scale})`}>
          {/* Grid */}
          <g>
            {Array.from({ length: Math.ceil(containerSize.w / gridStep) + 50 }).map((_, i) => (
              <line key={`gx-${i}`} x1={i * gridStep - 2000} y1={-2000} x2={i * gridStep - 2000} y2={2000} stroke="hsl(var(--muted))" strokeOpacity={0.1} />
            ))}
            {Array.from({ length: Math.ceil(containerSize.h / gridStep) + 50 }).map((_, i) => (
              <line key={`gy-${i}`} x1={-2000} y1={i * gridStep - 2000} x2={2000} y2={i * gridStep - 2000} stroke="hsl(var(--muted))" strokeOpacity={0.1} />
            ))}
          </g>

          {/* Edges */}
          {edges.map((e, idx) => {
            const d = pathForEdge(e);
            const mid = (() => {
              const a = state.layout[e.from];
              const b = state.layout[e.to];
              if (!a || !b) return { x: 0, y: 0 };
              const x1 = a.x + NODE_W / 2;
              const y1 = a.y;
              const x2 = b.x - NODE_W / 2;
              const y2 = b.y;
              return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
            })();
            const selected = state.selection.type === 'edge' && state.selection.edge && state.selection.edge.from === e.from && state.selection.edge.to === e.to;
            return (
              <g key={`e-${idx}`}>
                <path d={d} stroke={selected ? 'hsl(var(--accent))' : 'hsl(var(--primary))'} strokeWidth={selected ? 2.5 : 1.5} fill="none" markerEnd="url(#arrow)" className="cursor-pointer" onClick={(ev) => { ev.stopPropagation(); selectEdge(e); }} />
                <g transform={`translate(${mid.x},${mid.y})`}>
                  <foreignObject x={-8} y={-8} width={16} height={16}>
                    <button aria-label="Delete edge" className="opacity-0 hover:opacity-100 focus:opacity-100 transition bg-destructive text-destructive-foreground rounded-full w-4 h-4 text-[10px] leading-4" onClick={(ev) => { ev.stopPropagation(); selectEdge(e); const evt = new KeyboardEvent('keydown', { key: 'Delete' }); document.dispatchEvent(evt); }}>×</button>
                  </foreignObject>
                </g>
              </g>
            );
          })}

          {/* Nodes */}
          {state.flow.nodes.map(n => {
            const pos = state.layout[n.id] || { x: 0, y: 0 };
            const selected = state.selection.type === 'node' && state.selection.id === n.id;
            return (
              <NodeCard key={n.id} id={n.id} title={n.title} x={pos.x} y={pos.y} duration={n.durationMin} selected={selected} onMove={(nx, ny, pushHistory) => moveNode(n.id, nx, ny, pushHistory)} onSelect={() => selectNode(n.id)} onTitleEdit={(t) => toast.promise(new Promise(res => { setTimeout(() => { res(undefined); }, 50); }), { loading: 'Renaming...', success: () => { const e = new CustomEvent('node-title-edit', { detail: { id: n.id, title: t } }); document.dispatchEvent(e); return 'Title updated'; }, error: 'Error' });} onConnectStart={onConnectStart} />
            );
          })}

          {/* Temp connecting line */}
          {connecting && (
            <line x1={connecting.start?.x || 0} y1={connecting.start?.y || 0} x2={connecting.start?.x || 0} y2={connecting.start?.y || 0} stroke="hsl(var(--accent))" />
          )}
        </g>
      </svg>
      <MiniMap layout={state.layout} containerW={containerSize.w} containerH={containerSize.h} panX={state.panZoom.x} panY={state.panZoom.y} scale={state.panZoom.scale} onPan={(nx, ny) => setPanZoom({ ...state.panZoom, x: nx, y: ny })} />
      {/* Screen-reader navigator */}
      <div className="sr-only" aria-live="polite">
        Node navigator:
        <ul>
          {state.flow.nodes.map(n => (
            <li key={n.id}>
              {n.title} – {n.durationMin} minutes
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
