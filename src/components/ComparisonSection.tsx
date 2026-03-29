import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import {
  clamp,
  getPreparedText,
  layoutFlowRows,
  lerp,
  type CircleObstacle,
} from "../lib/pretextFlow";

const COMPARISON_TEXT =
  "Modern interfaces want text to negotiate with moving geometry. Traditional flow treats the paragraph as a rectangle. Pretext treats every line as a layout decision.";

type VisualCircle = {
  x: number;
  y: number;
  radius: number;
};

function resizeCanvas(canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  return { width: rect.width, height: rect.height, dpr };
}

function drawOrb(
  ctx: CanvasRenderingContext2D,
  orb: VisualCircle,
  innerColor: string,
  outerColor: string
) {
  const gradient = ctx.createRadialGradient(
    orb.x,
    orb.y,
    0,
    orb.x,
    orb.y,
    orb.radius
  );

  gradient.addColorStop(0, innerColor);
  gradient.addColorStop(1, outerColor);

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
  ctx.fill();
}

function getMetrics(width: number, height: number) {
  const compact = width < 420;

  return {
    font: compact ? '500 17px "Inter"' : '500 19px "Inter"',
    lineHeight: compact ? 28 : 31,
    insetX: compact ? 22 : 28,
    topInset: compact ? 74 : 82,
    bottomInset: compact ? 34 : 40,
    minSegmentWidth: compact ? 74 : 92,
    pointerRadius: clamp(Math.min(width, height) * 0.16, 54, 78),
    ambientRadius: clamp(Math.min(width, height) * 0.13, 42, 58),
  };
}

export default function ComparisonSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const domPanelRef = useRef<HTMLDivElement>(null);
  const domOrbPrimaryRef = useRef<HTMLDivElement>(null);
  const domOrbAmbientRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerTargetRef = useRef<VisualCircle>({
    x: 260,
    y: 170,
    radius: 68,
  });
  const pointerVisualRef = useRef<VisualCircle>({
    x: 260,
    y: 170,
    radius: 68,
  });
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const section = sectionRef.current;

    if (!section) {
      return;
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = section.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      const leftHalf = rect.width >= 1024 ? rect.width * 0.5 : rect.width;
      const localX = clamp(x, 32, leftHalf - 32);
      const localY = clamp(y - (rect.width >= 1024 ? 0 : rect.height * 0.17), 48, rect.height * 0.65);

      pointerTargetRef.current = {
        x: localX,
        y: localY,
        radius: clamp(Math.min(leftHalf, rect.height) * 0.12, 54, 76),
      };
    };

    const onPointerLeave = () => {
      const rect = section.getBoundingClientRect();
      const leftHalf = rect.width >= 1024 ? rect.width * 0.5 : rect.width;

      pointerTargetRef.current = {
        x: leftHalf * 0.68,
        y: rect.width >= 1024 ? rect.height * 0.42 : rect.height * 0.34,
        radius: clamp(Math.min(leftHalf, rect.height) * 0.12, 54, 76),
      };
    };

    onPointerLeave();
    section.addEventListener("pointermove", onPointerMove);
    section.addEventListener("pointerleave", onPointerLeave);

    return () => {
      section.removeEventListener("pointermove", onPointerMove);
      section.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  useEffect(() => {
    const domPanel = domPanelRef.current;
    const canvas = canvasRef.current;

    if (!domPanel || !canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return;
    }

    let frameHandle = 0;
    let preparedFont = "";
    let active = true;

    const render = (time: number) => {
      if (!active) {
        return;
      }

      const domRect = domPanel.getBoundingClientRect();
      const { width, height, dpr } = resizeCanvas(canvas);
      const metrics = getMetrics(width, height);

      if (preparedFont !== metrics.font) {
        preparedFont = metrics.font;
      }

      const prepared = getPreparedText(COMPARISON_TEXT, preparedFont);
      const pointerTarget = pointerTargetRef.current;
      const pointerVisual = pointerVisualRef.current;
      const drift = prefersReducedMotion ? 0 : time * 0.001;

      pointerVisual.x = lerp(pointerVisual.x, pointerTarget.x, prefersReducedMotion ? 1 : 0.12);
      pointerVisual.y = lerp(pointerVisual.y, pointerTarget.y, prefersReducedMotion ? 1 : 0.12);
      pointerVisual.radius = lerp(pointerVisual.radius, pointerTarget.radius, prefersReducedMotion ? 1 : 0.12);

      const ambientOrb: VisualCircle = {
        x: width * 0.34 + Math.cos(drift * 0.85) * 18,
        y: height * 0.68 + Math.sin(drift * 0.7) * 14,
        radius: metrics.ambientRadius,
      };

      const domOrbPrimary = domOrbPrimaryRef.current;
      const domOrbAmbient = domOrbAmbientRef.current;

      if (domOrbPrimary) {
        domOrbPrimary.style.width = `${pointerVisual.radius * 2}px`;
        domOrbPrimary.style.height = `${pointerVisual.radius * 2}px`;
        domOrbPrimary.style.transform = `translate(${pointerVisual.x - pointerVisual.radius}px, ${pointerVisual.y - pointerVisual.radius}px)`;
      }

      if (domOrbAmbient) {
        domOrbAmbient.style.width = `${ambientOrb.radius * 2}px`;
        domOrbAmbient.style.height = `${ambientOrb.radius * 2}px`;
        domOrbAmbient.style.transform = `translate(${ambientOrb.x - ambientOrb.radius}px, ${ambientOrb.y - ambientOrb.radius}px)`;
      }

      const obstacles: CircleObstacle[] = [
        {
          x: pointerVisual.x,
          y: pointerVisual.y,
          radius: pointerVisual.radius,
        },
        {
          x: ambientOrb.x,
          y: ambientOrb.y,
          radius: ambientOrb.radius,
        },
      ];

      const layout = layoutFlowRows(
        prepared,
        {
          x: metrics.insetX,
          y: metrics.topInset,
          width: width - metrics.insetX * 2,
          height: height - metrics.bottomInset,
          lineHeight: metrics.lineHeight,
          minSegmentWidth: metrics.minSegmentWidth,
        },
        obstacles
      );

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#0d1016";
      ctx.fillRect(0, 0, width, height);

      drawOrb(
        ctx,
        ambientOrb,
        "rgba(89, 219, 255, 0.24)",
        "rgba(89, 219, 255, 0)"
      );
      drawOrb(
        ctx,
        pointerVisual,
        "rgba(199, 117, 255, 0.3)",
        "rgba(199, 117, 255, 0)"
      );

      ctx.font = preparedFont;
      ctx.fillStyle = "rgba(245, 246, 252, 0.94)";
      ctx.textBaseline = "middle";

      for (const row of layout.rows) {
        for (const textRun of row.textRuns) {
          ctx.fillText(textRun.text, textRun.x, row.y);
        }
      }

      ctx.strokeStyle = "rgba(89, 219, 255, 0.22)";
      ctx.lineWidth = 1;
      for (const row of layout.rows) {
        for (const segment of row.segments) {
          ctx.strokeRect(segment.x, row.y - 11, segment.width, 22);
        }
      }

      frameHandle = window.requestAnimationFrame(render);
    };

    void document.fonts.ready.then(() => {
      const initialRect = domPanel.getBoundingClientRect();
      const initialMetrics = getMetrics(initialRect.width, initialRect.height);
      preparedFont = initialMetrics.font;
      frameHandle = window.requestAnimationFrame(render);
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(frameHandle);
    };
  }, [prefersReducedMotion]);

  return (
    <section
      className="relative px-6 py-24 sm:px-8 lg:px-12"
      id="comparison"
      ref={sectionRef}
    >
      <div className="mx-auto max-w-6xl">
        <div className="max-w-3xl">
          <p className="section-kicker">See The Difference</p>
          <h2 className="font-display mt-4 text-4xl font-semibold leading-tight text-white sm:text-5xl">
            The same obstacles tell two completely different stories.
          </h2>
          <p className="mt-6 text-lg leading-8 text-white/68">
            Move across the section. On the left, the browser paints a normal text block and
            the geometry simply sits on top of it. On the right, Pretext computes the available
            line segments first, then routes the paragraph around them.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <article className="surface-panel relative overflow-hidden rounded-[32px] border border-white/10">
            <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
              <div>
                <p className="text-sm font-semibold text-white">Traditional Flow</p>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-white/45">
                  Paint first, react later
                </p>
              </div>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-white/56">
                obstacle overlays text
              </span>
            </div>

            <div
              className="relative h-[380px] overflow-hidden px-7 pb-7 pt-8"
              ref={domPanelRef}
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.04),transparent_32%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-full bg-[radial-gradient(circle_at_center,rgba(199,117,255,0.4),rgba(199,117,255,0))] blur-2xl"
                ref={domOrbPrimaryRef}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-full bg-[radial-gradient(circle_at_center,rgba(89,219,255,0.32),rgba(89,219,255,0))] blur-2xl"
                ref={domOrbAmbientRef}
              />

              <div className="relative pt-10 text-[17px] leading-[1.85] text-white/82 sm:text-[19px]">
                {COMPARISON_TEXT}
              </div>

              <div className="relative mt-8 rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-sm leading-6 text-white/62">
                A normal paragraph still thinks in rectangles. Dynamic geometry becomes a visual
                collision, not a layout input.
              </div>
            </div>
          </article>

          <article className="surface-panel relative overflow-hidden rounded-[32px] border border-white/10">
            <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
              <div>
                <p className="text-sm font-semibold text-white">Pretext Flow</p>
                <p className="mt-1 text-xs uppercase tracking-[0.16em] text-white/45">
                  Compute before render
                </p>
              </div>
              <span className="rounded-full border border-cyan-300/18 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-200/78">
                obstacle defines segments
              </span>
            </div>

            <div className="relative h-[380px] overflow-hidden">
              <canvas
                aria-hidden="true"
                className="h-full w-full"
                ref={canvasRef}
              />
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
