import { useEffect, useRef, useState } from "react";
import { useInView } from "../hooks/useInView";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import {
  ensureFaceTracker,
  subscribeFaceTracker,
  type FaceTrackerSnapshot,
  type FaceTrackerStatus,
} from "../lib/faceTracker";
import {
  clamp,
  getPreparedText,
  layoutFlowRows,
  lerp,
  mapNormalizedCircle,
  type CircleObstacle,
} from "../lib/pretextFlow";

const PLAYGROUND_TEXT =
  "Text can route around live obstacles without measuring DOM boxes. Each row is computed from available segments, not guessed after paint.";

type ToggleState = {
  cursor: boolean;
  face: boolean;
  multiple: boolean;
  showSegments: boolean;
};

type CircleVisual = {
  x: number;
  y: number;
  radius: number;
};

type FaceUiState = {
  status: FaceTrackerStatus;
  message: string;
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

function getPlaygroundMetrics(width: number, height: number) {
  const mobile = width < 640;

  return {
    font: mobile ? '600 18px "Inter"' : '600 21px "Inter"',
    lineHeight: mobile ? 28 : 32,
    insetX: mobile ? 24 : 42,
    topInset: mobile ? 58 : 64,
    bottomInset: mobile ? 84 : 104,
    minSegmentWidth: mobile ? 82 : 94,
    pointerRadius: clamp(Math.min(width, height) * (mobile ? 0.115 : 0.13), 48, 82),
    floatingRadiusA: mobile ? 38 : 46,
    floatingRadiusB: mobile ? 42 : 54,
  };
}

function getFaceButtonText(status: FaceTrackerStatus) {
  if (status === "loading-model" || status === "requesting-camera") {
    return "Starting Camera";
  }

  if (status === "ready") {
    return "Camera Live";
  }

  if (status === "blocked" || status === "error") {
    return "Retry Camera";
  }

  return "Enable Camera";
}

export default function PlaygroundCanvas() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlsRef = useRef<ToggleState>({
    cursor: true,
    face: true,
    multiple: true,
    showSegments: false,
  });
  const pointerTargetRef = useRef<CircleVisual>({
    x: 520,
    y: 180,
    radius: 70,
  });
  const pointerVisualRef = useRef<CircleVisual>({
    x: 520,
    y: 180,
    radius: 70,
  });
  const faceVisualRef = useRef<CircleVisual>({
    x: 0,
    y: 0,
    radius: 0,
  });
  const faceSnapshotRef = useRef<FaceTrackerSnapshot>({
    status: "idle",
    message: "Camera off. Enable it to add a face obstacle.",
    face: null,
  });
  const prefersReducedMotion = usePrefersReducedMotion();
  const inView = useInView(wrapperRef, "-10% 0px -10% 0px");
  const [toggles, setToggles] = useState<ToggleState>({
    cursor: true,
    face: true,
    multiple: true,
    showSegments: false,
  });
  const [faceUi, setFaceUi] = useState<FaceUiState>({
    status: "idle",
    message: "Camera off. Enable it to add a face obstacle.",
  });
  const [cameraRequested, setCameraRequested] = useState(false);

  useEffect(() => {
    controlsRef.current = toggles;
  }, [toggles]);

  useEffect(() => {
    const unsubscribe = subscribeFaceTracker((next) => {
      faceSnapshotRef.current = next;

      setFaceUi((current) => {
        if (current.status === next.status && current.message === next.message) {
          return current;
        }

        return {
          status: next.status,
          message: next.message,
        };
      });
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (
      !cameraRequested ||
      !inView ||
      faceUi.status === "ready" ||
      faceUi.status === "loading-model" ||
      faceUi.status === "requesting-camera" ||
      faceUi.status === "unsupported"
    ) {
      return;
    }

    void ensureFaceTracker();
  }, [cameraRequested, faceUi.status, inView]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const metrics = getPlaygroundMetrics(rect.width, rect.height);

      pointerTargetRef.current = {
        x: clamp(x, 40, rect.width - 40),
        y: clamp(y, 40, rect.height - 40),
        radius: metrics.pointerRadius,
      };
    };

    const onPointerLeave = () => {
      const rect = canvas.getBoundingClientRect();
      const metrics = getPlaygroundMetrics(rect.width, rect.height);

      pointerTargetRef.current = {
        x: rect.width * 0.78,
        y: rect.height * 0.38,
        radius: metrics.pointerRadius,
      };
    };

    onPointerLeave();
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);

    return () => {
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return;
    }

    let frameHandle = 0;
    let active = true;
    let preparedFont = "";

    const render = (time: number) => {
      if (!active) {
        return;
      }

      const { width, height, dpr } = resizeCanvas(canvas);
      const metrics = getPlaygroundMetrics(width, height);

      if (preparedFont !== metrics.font) {
        preparedFont = metrics.font;
      }

      const prepared = getPreparedText(PLAYGROUND_TEXT, preparedFont);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#0d0f14";
      ctx.fillRect(0, 0, width, height);

      const drift = prefersReducedMotion ? 0 : time * 0.001;
      const pointerTarget = pointerTargetRef.current;
      const pointerVisual = pointerVisualRef.current;

      pointerVisual.x = lerp(pointerVisual.x, pointerTarget.x, prefersReducedMotion ? 1 : 0.14);
      pointerVisual.y = lerp(pointerVisual.y, pointerTarget.y, prefersReducedMotion ? 1 : 0.14);
      pointerVisual.radius = lerp(pointerVisual.radius, pointerTarget.radius, prefersReducedMotion ? 1 : 0.12);

      const faceSnapshot = faceSnapshotRef.current;
      const faceVisual = faceVisualRef.current;
      const mappedFace = faceSnapshot.face
        ? mapNormalizedCircle(
            {
              x: faceSnapshot.face.x,
              y: faceSnapshot.face.y,
              radius: faceSnapshot.face.radius,
            },
            width,
            height
          )
        : null;

      if (mappedFace) {
        faceVisual.x = lerp(faceVisual.x, mappedFace.x, prefersReducedMotion ? 1 : 0.12);
        faceVisual.y = lerp(faceVisual.y, mappedFace.y, prefersReducedMotion ? 1 : 0.12);
        faceVisual.radius = lerp(faceVisual.radius, clamp(mappedFace.radius, 48, 88), prefersReducedMotion ? 1 : 0.12);
      } else {
        faceVisual.radius = lerp(faceVisual.radius, 0, prefersReducedMotion ? 1 : 0.16);
      }

      const controls = controlsRef.current;
      const obstacles: CircleObstacle[] = [];

      if (controls.cursor) {
        obstacles.push({
          x: pointerVisual.x,
          y: pointerVisual.y,
          radius: pointerVisual.radius,
        });
      }

      if (controls.face && faceVisual.radius > 20) {
        obstacles.push({
          x: faceVisual.x,
          y: faceVisual.y,
          radius: faceVisual.radius,
        });
      }

      if (controls.multiple) {
        obstacles.push(
          {
            x: width * 0.24 + Math.sin(drift * 1.1) * 28,
            y: height * 0.68 + Math.cos(drift * 0.7) * 16,
            radius: metrics.floatingRadiusA,
          },
          {
            x: width * 0.56 + Math.cos(drift * 0.85) * 34,
            y: height * 0.58 + Math.sin(drift * 0.95) * 22,
            radius: metrics.floatingRadiusB,
          }
        );
      }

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

      if (controls.showSegments) {
        for (const row of layout.rows) {
          for (const segment of row.segments) {
            ctx.fillStyle = "rgba(114, 214, 255, 0.08)";
            ctx.strokeStyle = "rgba(114, 214, 255, 0.24)";
            ctx.lineWidth = 1;
            ctx.fillRect(segment.x, row.y - 12, segment.width, 24);
            ctx.strokeRect(segment.x, row.y - 12, segment.width, 24);
          }
        }
      }

      ctx.fillStyle = "rgba(246, 246, 252, 0.92)";
      ctx.font = preparedFont;
      ctx.textBaseline = "middle";

      for (const row of layout.rows) {
        for (const textRun of row.textRuns) {
          ctx.fillText(textRun.text, textRun.x, row.y);
        }
      }

      for (const obstacle of obstacles) {
        const gradient = ctx.createRadialGradient(
          obstacle.x,
          obstacle.y,
          0,
          obstacle.x,
          obstacle.y,
          obstacle.radius
        );

        const color = obstacle === obstacles[0]
          ? "rgba(195, 116, 255, 0.34)"
          : "rgba(72, 214, 255, 0.28)";

        gradient.addColorStop(0, color);
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(obstacle.x, obstacle.y, obstacle.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      frameHandle = window.requestAnimationFrame(render);
    };

    void document.fonts.ready.then(() => {
      frameHandle = window.requestAnimationFrame(render);
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(frameHandle);
    };
  }, [prefersReducedMotion]);

  const faceToggleActive = toggles.face;
  const cameraButtonText = getFaceButtonText(faceUi.status);
  const cameraPending = faceUi.status === "loading-model" || faceUi.status === "requesting-camera";
  const cameraActive = faceUi.status === "ready";

  return (
    <div
      className="space-y-4"
      ref={wrapperRef}
    >
      <p className="sr-only">
        Playground canvas showing Pretext text reflow around cursor, optional face
        detection, and animated obstacles. Layout segments can be toggled for inspection.
      </p>

      <div className="flex flex-wrap gap-3">
        {[
          { key: "cursor", label: "Cursor" },
          { key: "face", label: "Face detection" },
          { key: "multiple", label: "Multiple obstacles" },
          { key: "showSegments", label: "Show layout segments" },
        ].map((toggle) => (
          <label
            key={toggle.key}
            className="surface-panel flex cursor-pointer items-center gap-3 rounded-full px-4 py-2 text-sm text-white/82"
          >
            <input
              checked={toggles[toggle.key as keyof ToggleState]}
              className="h-4 w-4 accent-cyan-300"
              onChange={(event) => {
                const checked = event.target.checked;
                setToggles((current) => ({
                  ...current,
                  [toggle.key]: checked,
                }));
              }}
              type="checkbox"
            />
            <span>{toggle.label}</span>
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          aria-live="polite"
          className="text-sm leading-6 text-white/60"
        >
          {faceToggleActive
            ? faceUi.message
            : "Face detection is toggled off. Cursor and synthetic obstacles still demonstrate the layout engine."}
        </p>

        {faceToggleActive && (
          <button
            className={cameraActive ? "button-solid" : "button-ghost"}
            disabled={cameraPending || cameraActive}
            onClick={() => {
              setCameraRequested(true);
              if (inView) {
                void ensureFaceTracker();
              }
            }}
            type="button"
          >
            {cameraButtonText}
          </button>
        )}
      </div>

      <div className="surface-panel relative overflow-hidden rounded-[32px] border border-white/10">
        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 text-xs text-white/55">
          <span>Incremental canvas layout with live exclusions</span>
          <span>{prefersReducedMotion ? "Reduced motion on" : "Live motion"}</span>
        </div>
        <canvas
          aria-hidden="true"
          ref={canvasRef}
          className="h-[420px] w-full"
        />
      </div>
    </div>
  );
}
