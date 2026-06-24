declare module 'd3-delaunay' {
  export class Delaunay<P = unknown> {
    triangles: Uint32Array;
    static from<P>(
      points: P[],
      fx?: (point: P, index: number, points: P[]) => number,
      fy?: (point: P, index: number, points: P[]) => number,
    ): Delaunay<P>;
    neighbors(index: number): Iterable<number>;
    voronoi(bounds: [number, number, number, number]): {
      cellPolygon(index: number): [number, number][] | null;
    };
  }
}
