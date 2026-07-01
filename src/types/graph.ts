export type PointId = string;

export type GraphType =
  | 'voronoi'
  | 'delaunay'
  | 'rng'
  | 'rngStar'
  | 'gabriel'
  | 'urquhart'
  | 'mrng'
  | 'nsg'
  | 'nng'
  | 'kNng'
  | 'nnDescent';

export type InteractionMode = 'insert' | 'delete' | 'drag' | 'search';
export type DelaunayStrategy = 'library' | 'divide';

export interface Point2D {
  id: PointId;
  x: number;
  y: number;
  layer?: number;
  selected?: boolean;
  isQuery?: boolean;
  visualStatus?: 'entry' | 'candidate' | 'visited' | 'result' | 'current';
}

export interface GraphEdge {
  id: string;
  source: PointId;
  target: PointId;
  directed: boolean;
  status: 'candidate' | 'kept' | 'deleted' | 'blocked' | 'added' | 'removed' | 'highlight';
  reason?: string;
  weight?: number;
  layer?: number;
}

export type Overlay =
  | {
      type: 'circle';
      center: { x: number; y: number };
      radius: number;
      status: 'empty' | 'blocked' | 'candidate';
      label?: string;
    }
  | {
      type: 'lune';
      p: PointId;
      q: PointId;
      radius: number;
      blockers: PointId[];
    }
  | {
      type: 'voronoi';
      cells: string[];
      highlightIndex?: number;
    }
  | {
      type: 'fortune';
      sweepX: number;
      beachLinePaths: string[];
      parabolaPaths: { siteId: PointId; path: string }[];
      breakpoints: { x: number; y: number; leftSiteId: PointId; rightSiteId: PointId }[];
      beachLineQueue: PointId[];
      cells: string[];
      processedSiteIds: PointId[];
      event?: {
        type: 'site' | 'circle';
        x: number;
        y: number;
        siteIds: PointId[];
        center?: { x: number; y: number };
        radius?: number;
        arcTriple?: [PointId, PointId, PointId];
        disappearingArcId?: PointId;
      };
    }
  | {
      type: 'triangle';
      points: [PointId, PointId, PointId];
      status: 'candidate' | 'kept' | 'deleted';
      label?: string;
    }
  | {
      type: 'partition';
      axis: 'x' | 'y';
      value: number;
      label?: string;
    }
  | {
      type: 'searchPath';
      pointIds: PointId[];
      label?: string;
    };

export interface AnimationStep {
  id: string;
  title: string;
  description: string;
  points: Point2D[];
  edges: GraphEdge[];
  overlays?: Overlay[];
  focusPointIds?: PointId[];
  focusEdgeIds?: string[];
}

export interface AlgorithmParams {
  width: number;
  height: number;
  k: number;
  maxDegree: number;
  delaunayStrategy?: DelaunayStrategy;
}

export interface GraphDefinition {
  label: string;
  definition: string;
  note?: string;
}
