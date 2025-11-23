export interface Node {
  id: string;
  title: string;
  durationMin: number; // 1..120
}

export interface Edge {
  from: string;
  to: string;
}

export interface Flow {
  nodes: Node[];
  edges: Edge[];
}

export interface LayoutMap {
  [id: string]: { x: number; y: number };
}

export interface ScheduleResult {
  order: string[];
  startTimes: Record<string, number>;
  endTimes: Record<string, number>;
  criticalPath: string[];
  totalMinutes: number;
  isolatedNodes: string[];
}
