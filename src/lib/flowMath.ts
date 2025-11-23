import { Edge, Flow, Node, ScheduleResult } from '@/types/flow';

export function clampDuration(mins: number): number {
  return Math.max(1, Math.min(120, Math.round(mins)));
}

export function findNode(flow: Flow, id: string): Node | undefined {
  return flow.nodes.find(n => n.id === id);
}

export function predecessors(edges: Edge[], id: string): string[] {
  return edges.filter(e => e.to === id).map(e => e.from);
}

export function successors(edges: Edge[], id: string): string[] {
  return edges.filter(e => e.from === id).map(e => e.to);
}

export function wouldIntroduceCycle(edges: Edge[], from: string, to: string): boolean {
  if (from === to) return true;
  // Check if there's a path from 'to' to 'from'
  const adj: Record<string, string[]> = {};
  for (const e of edges) {
    if (!adj[e.from]) adj[e.from] = [];
    adj[e.from].push(e.to);
  }
  // Add tentative edge
  if (!adj[from]) adj[from] = [];
  adj[from].push(to);
  const visited = new Set<string>();
  const stack: string[] = [to];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === from) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const next = adj[cur] || [];
    for (const v of next) stack.push(v);
  }
  return false;
}

export function topologicalOrder(flow: Flow): string[] {
  const indeg: Record<string, number> = {};
  const adj: Record<string, string[]> = {};
  for (const n of flow.nodes) {
    indeg[n.id] = 0;
    adj[n.id] = [];
  }
  for (const e of flow.edges) {
    if (indeg[e.to] === undefined) indeg[e.to] = 0;
    indeg[e.to]++;
    if (!adj[e.from]) adj[e.from] = [];
    adj[e.from].push(e.to);
  }
  const q: string[] = Object.keys(indeg).filter(id => indeg[id] === 0);
  const order: string[] = [];
  while (q.length) {
    const id = q.shift()!;
    order.push(id);
    for (const v of adj[id] || []) {
      indeg[v]--;
      if (indeg[v] === 0) q.push(v);
    }
  }
  // If not all nodes processed, there is a cycle
  if (order.length !== flow.nodes.length) {
    // Return best-effort: append remaining nodes deterministically
    const remaining = flow.nodes.map(n => n.id).filter(id => !order.includes(id));
    return order.concat(remaining);
  }
  return order;
}

export function computeSchedule(flow: Flow): ScheduleResult {
  const order = topologicalOrder(flow);
  const startTimes: Record<string, number> = {};
  const endTimes: Record<string, number> = {};
  const bestPred: Record<string, string | null> = {};
  const nodeMap: Record<string, Node> = Object.fromEntries(flow.nodes.map(n => [n.id, n]));
  // Isolated nodes (no incident edges)
  const isolatedNodes = flow.nodes
    .filter(n => !flow.edges.some(e => e.from === n.id || e.to === n.id))
    .map(n => n.id);

  for (const id of order) {
    const preds = predecessors(flow.edges, id);
    let maxEnd = 0;
    let maxPred: string | null = null;
    for (const p of preds) {
      if (endTimes[p] !== undefined && endTimes[p] > maxEnd) {
        maxEnd = endTimes[p];
        maxPred = p;
      }
    }
    const dur = clampDuration(nodeMap[id]?.durationMin ?? 1);
    startTimes[id] = maxEnd;
    endTimes[id] = maxEnd + dur;
    bestPred[id] = maxPred;
  }
  // Find overall finish
  let maxEnd = 0;
  let lastNode: string | null = null;
  for (const id of order) {
    if (endTimes[id] >= maxEnd) {
      maxEnd = endTimes[id];
      lastNode = id;
    }
  }
  const criticalPath: string[] = [];
  if (lastNode) {
    let cur: string | null = lastNode;
    while (cur) {
      criticalPath.unshift(cur);
      cur = bestPred[cur];
    }
  }
  return {
    order,
    startTimes,
    endTimes,
    criticalPath,
    totalMinutes: maxEnd,
    isolatedNodes,
  };
}

export function edgeKey(e: Edge): string {
  return `${e.from}->${e.to}`;
}

export function edgesEqual(a: Edge, b: Edge): boolean {
  return a.from === b.from && a.to === b.to;
}
