import React, { ReactNode, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Flow, Node, Edge } from '@/types/flow';
import { clampDuration, computeSchedule, wouldIntroduceCycle } from '@/lib/flowMath';
import { useToast } from '@/hooks/use-toast';

interface Snapshot {
  flow: Flow;
  layout: Record<string, { x: number; y: number }>;
  selection: { type: 'node' | 'edge' | null; id?: string; edge?: Edge };
}

interface FlowState extends Snapshot {
  panZoom: { x: number; y: number; scale: number };
  past: Snapshot[];
  future: Snapshot[];
  ariaMessage: string;
}

const initialSeed: Snapshot = {
  flow: {
    nodes: [
      { id: 'A', title: 'A: Ingest', durationMin: 20 },
      { id: 'B', title: 'B: Clean', durationMin: 25 },
      { id: 'C', title: 'C: Transform', durationMin: 45 },
      { id: 'D', title: 'D: Merge', durationMin: 30 },
      { id: 'E', title: 'E: Publish', durationMin: 15 },
    ],
    edges: [
      { from: 'A', to: 'B' },
      { from: 'A', to: 'C' },
      { from: 'B', to: 'D' },
      { from: 'C', to: 'D' },
      { from: 'D', to: 'E' },
    ],
  },
  layout: {
    A: { x: 0, y: 0 },
    B: { x: 220, y: 0 },
    C: { x: 220, y: 120 },
    D: { x: 440, y: 60 },
    E: { x: 660, y: 60 },
  },
  selection: { type: null },
};

type Action =
  | { type: 'LOAD'; snapshot: Snapshot }
  | { type: 'SET_ARIA'; message: string }
  | { type: 'PUSH_HISTORY' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SET_SELECTION'; selection: FlowState['selection'] }
  | { type: 'SET_PANZOOM'; panZoom: FlowState['panZoom'] }
  | { type: 'ADD_NODE'; node: Node; pos: { x: number; y: number } }
  | { type: 'UPDATE_NODE_TITLE'; id: string; title: string }
  | { type: 'UPDATE_NODE_DURATION'; id: string; durationMin: number }
  | { type: 'MOVE_NODE'; id: string; x: number; y: number }
  | { type: 'ADD_EDGE'; edge: Edge }
  | { type: 'DELETE_NODE'; id: string }
  | { type: 'DELETE_EDGE'; edge: Edge };

function reducer(state: FlowState, action: Action): FlowState {
  switch (action.type) {
    case 'LOAD': {
      const snap = action.snapshot;
      return { ...state, flow: snap.flow, layout: snap.layout, selection: snap.selection, past: [], future: [], ariaMessage: '' };
    }
    case 'SET_ARIA': {
      return { ...state, ariaMessage: action.message };
    }
    case 'PUSH_HISTORY': {
      const snap: Snapshot = { flow: state.flow, layout: state.layout, selection: state.selection };
      return { ...state, past: [...state.past, snap], future: [] };
    }
    case 'UNDO': {
      if (!state.past.length) return state;
      const past = [...state.past];
      const prev = past.pop()!;
      const cur: Snapshot = { flow: state.flow, layout: state.layout, selection: state.selection };
      return { ...state, flow: prev.flow, layout: prev.layout, selection: prev.selection, past, future: [cur, ...state.future] };
    }
    case 'REDO': {
      if (!state.future.length) return state;
      const [next, ...rest] = state.future;
      const cur: Snapshot = { flow: state.flow, layout: state.layout, selection: state.selection };
      return { ...state, flow: next.flow, layout: next.layout, selection: next.selection, past: [...state.past, cur], future: rest };
    }
    case 'SET_SELECTION': {
      return { ...state, selection: action.selection };
    }
    case 'SET_PANZOOM': {
      return { ...state, panZoom: action.panZoom };
    }
    case 'ADD_NODE': {
      const flow: Flow = { nodes: [...state.flow.nodes, action.node], edges: state.flow.edges };
      const layout = { ...state.layout, [action.node.id]: { x: action.pos.x, y: action.pos.y } };
      return { ...state, flow, layout, selection: { type: 'node', id: action.node.id } };
    }
    case 'UPDATE_NODE_TITLE': {
      const flow: Flow = {
        nodes: state.flow.nodes.map(n => (n.id === action.id ? { ...n, title: action.title } : n)),
        edges: state.flow.edges,
      };
      return { ...state, flow };
    }
    case 'UPDATE_NODE_DURATION': {
      const flow: Flow = {
        nodes: state.flow.nodes.map(n => (n.id === action.id ? { ...n, durationMin: clampDuration(action.durationMin) } : n)),
        edges: state.flow.edges,
      };
      return { ...state, flow };
    }
    case 'MOVE_NODE': {
      const layout = { ...state.layout, [action.id]: { x: action.x, y: action.y } };
      return { ...state, layout };
    }
    case 'ADD_EDGE': {
      // Collapse duplicates
      const exists = state.flow.edges.some(e => e.from === action.edge.from && e.to === action.edge.to);
      if (exists) return state; // no-op
      const flow: Flow = { nodes: state.flow.nodes, edges: [...state.flow.edges, action.edge] };
      return { ...state, flow, selection: { type: 'edge', edge: action.edge } };
    }
    case 'DELETE_NODE': {
      const flow: Flow = {
        nodes: state.flow.nodes.filter(n => n.id !== action.id),
        edges: state.flow.edges.filter(e => e.from !== action.id && e.to !== action.id),
      };
      const layout = { ...state.layout };
      delete layout[action.id];
      return { ...state, flow, layout, selection: { type: null } };
    }
    case 'DELETE_EDGE': {
      const flow: Flow = { nodes: state.flow.nodes, edges: state.flow.edges.filter(e => !(e.from === action.edge.from && e.to === action.edge.to)) };
      return { ...state, flow, selection: { type: null } };
    }
    default:
      return state;
  }
}

interface FlowContextType {
  state: FlowState;
  schedule: ReturnType<typeof computeSchedule>;
  addNodeCentered: (containerSize: { w: number; h: number }, scale: number) => void;
  updateNodeTitle: (id: string, title: string) => void;
  updateNodeDuration: (id: string, durationMin: number, announce?: boolean) => void;
  moveNode: (id: string, x: number, y: number, pushHistory?: boolean) => void;
  tryAddEdge: (from: string, to: string) => void;
  deleteNode: (id: string) => void;
  deleteSelected: () => void;
  selectNode: (id: string) => void;
  selectEdge: (edge: Edge) => void;
  clearSelection: () => void;
  undo: () => void;
  redo: () => void;
  setPanZoom: (pz: FlowState['panZoom']) => void;
  centerOnNode: (id: string, containerW: number, containerH: number) => void;
}

const FlowContext = React.createContext<FlowContextType | undefined>(undefined);

function genId(existing: string[]): string {
  // Generate readable IDs: A-Z then A1, A2...
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  for (const ch of alphabet) if (!existing.includes(ch)) return ch;
  let i = 1;
  while (true) {
    for (const ch of alphabet) {
      const candidate = `${ch}${i}`;
      if (!existing.includes(candidate)) return candidate;
    }
    i++;
  }
}

export const FlowProvider = ({ children }: { children: ReactNode }) => {
  const { toast } = useToast();
  const [loadedFromUrl, setLoadedFromUrl] = useState<boolean>(false);
  const [state, dispatch] = useReducer(reducer, {
    ...initialSeed,
    panZoom: { x: 80, y: 80, scale: 1 },
    past: [],
    future: [],
    ariaMessage: '',
  });

  const schedule = useMemo(() => computeSchedule(state.flow), [state.flow]);

  // Persist to localStorage
  useEffect(() => {
    const snap: Snapshot = { flow: state.flow, layout: state.layout, selection: state.selection };
    try {
      window.localStorage.setItem('workflow-snapshot', JSON.stringify(snap));
    } catch {}
  }, [state.flow, state.layout, state.selection]);

  // Load from localStorage if no URL
  useEffect(() => {
    if (loadedFromUrl) return;
    const raw = window.localStorage.getItem('workflow-snapshot');
    if (raw) {
      try {
        const snap = JSON.parse(raw) as Snapshot;
        dispatch({ type: 'LOAD', snapshot: snap });
      } catch {}
    }
  }, [loadedFromUrl]);

  // URL hash sync
  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      try {
        const json = decodeURIComponent(escape(atob(hash)));
        const snap = JSON.parse(json) as Snapshot;
        dispatch({ type: 'LOAD', snapshot: snap });
        setLoadedFromUrl(true);
      } catch {}
    }
  }, []);
  useEffect(() => {
    const snap: Snapshot = { flow: state.flow, layout: state.layout, selection: state.selection };
    try {
      const json = JSON.stringify(snap);
      const encoded = btoa(unescape(encodeURIComponent(json)));
      history.replaceState(null, '', `${location.pathname}#${encoded}`);
    } catch {}
  }, [state.flow, state.layout, state.selection]);

  const pushHistory = useCallback(() => dispatch({ type: 'PUSH_HISTORY' }), []);

  const addNodeCentered = useCallback((containerSize: { w: number; h: number }, scale: number) => {
    pushHistory();
    const ids = state.flow.nodes.map(n => n.id);
    const id = genId(ids);
    const node: Node = { id, title: `${id}: New Step`, durationMin: 10 };
    // Center in view: translate screen center to world
    const wx = (containerSize.w / 2 - state.panZoom.x) / scale;
    const wy = (containerSize.h / 2 - state.panZoom.y) / scale;
    dispatch({ type: 'ADD_NODE', node, pos: { x: Math.round(wx / 8) * 8, y: Math.round(wy / 8) * 8 } });
  }, [pushHistory, state.flow.nodes, state.panZoom.x, state.panZoom.y]);

  const updateNodeTitle = useCallback((id: string, title: string) => {
    pushHistory();
    dispatch({ type: 'UPDATE_NODE_TITLE', id, title });
  }, [pushHistory]);

  const updateNodeDuration = useCallback((id: string, durationMin: number, announce?: boolean) => {
    pushHistory();
    const clamped = clampDuration(durationMin);
    dispatch({ type: 'UPDATE_NODE_DURATION', id, durationMin: clamped });
    if (announce) {
      dispatch({ type: 'SET_ARIA', message: `Duration set to ${clamped} minutes` });
      toast({ title: 'Duration updated', description: `${clamped} minutes`, duration: 1500 });
    }
  }, [pushHistory, toast]);

  const moveNode = useCallback((id: string, x: number, y: number, pushHist?: boolean) => {
    if (pushHist) pushHistory();
    const sx = Math.round(x / 8) * 8;
    const sy = Math.round(y / 8) * 8;
    dispatch({ type: 'MOVE_NODE', id, x: sx, y: sy });
  }, [pushHistory]);

  const tryAddEdge = useCallback((from: string, to: string) => {
    if (from === to) {
      dispatch({ type: 'SET_ARIA', message: 'Edge rejected: cannot connect a node to itself' });
      toast({ title: 'Edge rejected', description: 'Cannot connect a node to itself', duration: 2000 });
      return;
    }
    const cycle = wouldIntroduceCycle(state.flow.edges, from, to);
    if (cycle) {
      dispatch({ type: 'SET_ARIA', message: 'Edge rejected: would create a cycle' });
      toast({ title: 'Edge rejected', description: 'Would create a cycle', duration: 2500 });
      return;
    }
    pushHistory();
    dispatch({ type: 'ADD_EDGE', edge: { from, to } });
  }, [pushHistory, state.flow.edges, toast]);

  const deleteNode = useCallback((id: string) => {
    pushHistory();
    dispatch({ type: 'DELETE_NODE', id });
  }, [pushHistory]);

  const deleteSelected = useCallback(() => {
    const sel = state.selection;
    if (sel.type === 'node' && sel.id) deleteNode(sel.id);
    else if (sel.type === 'edge' && sel.edge) {
      pushHistory();
      dispatch({ type: 'DELETE_EDGE', edge: sel.edge });
    }
  }, [deleteNode, state.selection, pushHistory]);

  const selectNode = useCallback((id: string) => {
    dispatch({ type: 'SET_SELECTION', selection: { type: 'node', id } });
  }, []);

  const selectEdge = useCallback((edge: Edge) => {
    dispatch({ type: 'SET_SELECTION', selection: { type: 'edge', edge } });
  }, []);

  const clearSelection = useCallback(() => {
    dispatch({ type: 'SET_SELECTION', selection: { type: null } });
  }, []);

  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);

  const setPanZoom = useCallback((pz: FlowState['panZoom']) => dispatch({ type: 'SET_PANZOOM', panZoom: pz }), []);

  const centerOnNode = useCallback((id: string, containerW: number, containerH: number) => {
    const pos = state.layout[id];
    if (!pos) return;
    const nx = containerW / 2 - pos.x * state.panZoom.scale;
    const ny = containerH / 2 - pos.y * state.panZoom.scale;
    dispatch({ type: 'SET_PANZOOM', panZoom: { ...state.panZoom, x: nx, y: ny } });
  }, [state.layout, state.panZoom]);

  const value: FlowContextType = {
    state,
    schedule,
    addNodeCentered,
    updateNodeTitle,
    updateNodeDuration,
    moveNode,
    tryAddEdge,
    deleteNode,
    deleteSelected,
    selectNode,
    selectEdge,
    clearSelection,
    undo,
    redo,
    setPanZoom,
    centerOnNode,
  };

  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
};

export function useFlow() {
  const ctx = React.useContext(FlowContext);
  if (!ctx) throw new Error('useFlow must be used within FlowProvider');
  return ctx;
}
