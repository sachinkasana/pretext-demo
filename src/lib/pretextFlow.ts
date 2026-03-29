import {
  layoutNextLine,
  prepareWithSegments,
  type LayoutCursor,
  type PreparedTextWithSegments,
} from "@chenglou/pretext";

export type CircleObstacle = {
  x: number;
  y: number;
  radius: number;
};

export type FlowBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  lineHeight: number;
  minSegmentWidth?: number;
};

export type FlowSegment = {
  x: number;
  width: number;
};

export type FlowRowText = {
  x: number;
  text: string;
  measuredWidth: number;
  availableWidth: number;
};

export type FlowRow = {
  y: number;
  segments: FlowSegment[];
  textRuns: FlowRowText[];
};

export type FlowLayoutResult = {
  rows: FlowRow[];
  nextCursor: LayoutCursor;
  exhausted: boolean;
};

const INITIAL_CURSOR: LayoutCursor = {
  segmentIndex: 0,
  graphemeIndex: 0,
};

const preparedCache = new Map<string, PreparedTextWithSegments>();

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(current: number, target: number, alpha: number) {
  return current + (target - current) * alpha;
}

export function getPreparedText(text: string, font: string) {
  const key = `${font}::${text}`;
  const cached = preparedCache.get(key);

  if (cached) {
    return cached;
  }

  const prepared = prepareWithSegments(text, font);
  preparedCache.set(key, prepared);
  return prepared;
}

export function buildSegmentsForLine(
  x: number,
  width: number,
  baselineY: number,
  obstacles: CircleObstacle[],
  minSegmentWidth = 110
): FlowSegment[] {
  let segments: FlowSegment[] = [{ x, width }];

  for (const obstacle of obstacles) {
    const dy = Math.abs(baselineY - obstacle.y);

    if (dy >= obstacle.radius) {
      continue;
    }

    const dx = Math.sqrt(obstacle.radius * obstacle.radius - dy * dy);
    const leftEdge = obstacle.x - dx;
    const rightEdge = obstacle.x + dx;

    segments = segments.flatMap((segment) => {
      const segmentStart = segment.x;
      const segmentEnd = segment.x + segment.width;

      if (rightEdge <= segmentStart || leftEdge >= segmentEnd) {
        return [segment];
      }

      const next: FlowSegment[] = [];
      const leftWidth = leftEdge - segmentStart;
      const rightWidth = segmentEnd - rightEdge;

      if (leftWidth > 0) {
        next.push({ x: segmentStart, width: leftWidth });
      }

      if (rightWidth > 0) {
        next.push({ x: rightEdge, width: rightWidth });
      }

      return next;
    });
  }

  return segments
    .filter((segment) => segment.width >= minSegmentWidth)
    .sort((left, right) => left.x - right.x);
}

export function layoutFlowRows(
  prepared: PreparedTextWithSegments,
  bounds: FlowBounds,
  obstacles: CircleObstacle[],
  start: LayoutCursor = INITIAL_CURSOR
): FlowLayoutResult {
  const rows: FlowRow[] = [];
  let cursor = { ...start };
  let exhausted = false;
  const maxY = bounds.y + bounds.height;

  outer: for (
    let baselineY = bounds.y;
    baselineY <= maxY;
    baselineY += bounds.lineHeight
  ) {
    const segments = buildSegmentsForLine(
      bounds.x,
      bounds.width,
      baselineY,
      obstacles,
      bounds.minSegmentWidth
    );

    if (!segments.length) {
      rows.push({
        y: baselineY,
        segments: [],
        textRuns: [],
      });
      continue;
    }

    const textRuns: FlowRowText[] = [];

    for (const segment of segments) {
      const line = layoutNextLine(prepared, cursor, segment.width);

      if (!line) {
        exhausted = true;
        break outer;
      }

      textRuns.push({
        x: segment.x,
        text: line.text,
        measuredWidth: line.width,
        availableWidth: segment.width,
      });

      cursor = line.end;
    }

    rows.push({
      y: baselineY,
      segments,
      textRuns,
    });
  }

  return {
    rows,
    nextCursor: cursor,
    exhausted,
  };
}

export function mapNormalizedCircle(
  normalized: CircleObstacle,
  width: number,
  height: number
): CircleObstacle {
  const size = Math.min(width, height);

  return {
    x: normalized.x * width,
    y: normalized.y * height,
    radius: normalized.radius * size,
  };
}
