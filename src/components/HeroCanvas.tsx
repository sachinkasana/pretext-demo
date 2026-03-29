import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useInView } from "../hooks/useInView";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import {
  ensureFaceTracker,
  getFaceTrackerVideo,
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

const HERO_TEXT =
  "The future of layout is not CSS. Layout should be predictable, deterministic, and computed before rendering. Interfaces need text that can negotiate with motion, media, and live geometry without falling back to DOM measurements. When layout becomes a pure function, the canvas stops being a visual trick and starts behaving like a real typesetting system. This is what interactive editorial UI looks like when the browser stops guessing.";

type VisualCircle = {
  x: number;
  y: number;
  radius: number;
};

type FaceUiState = {
  status: FaceTrackerStatus;
  message: string;
};

type HeroPresetId = "editorial" | "poster" | "kinetic";

type HeroPreset = {
  id: HeroPresetId;
  label: string;
  fontScale: number;
  lineHeightScale: number;
  widthScale: number;
  heightScale: number;
  minSegmentScale: number;
  pointerScale: number;
  textColor: string;
  pointerInner: string;
  pointerOuter: string;
  pointerAccentInner: string;
  pointerAccentOuter: string;
  ambientAInner: string;
  ambientAOuter: string;
  ambientBInner: string;
  ambientBOuter: string;
  faceInner: string;
  faceOuter: string;
};

const HERO_PRESETS: HeroPreset[] = [
  {
    id: "editorial",
    label: "Editorial",
    fontScale: 1,
    lineHeightScale: 1,
    widthScale: 1,
    heightScale: 1,
    minSegmentScale: 1,
    pointerScale: 1,
    textColor: "rgba(245, 247, 248, 0.96)",
    pointerInner: "rgba(80, 170, 184, 0.3)",
    pointerOuter: "rgba(80, 170, 184, 0)",
    pointerAccentInner: "rgba(192, 154, 96, 0.16)",
    pointerAccentOuter: "rgba(192, 154, 96, 0)",
    ambientAInner: "rgba(51, 112, 148, 0.18)",
    ambientAOuter: "rgba(51, 112, 148, 0)",
    ambientBInner: "rgba(78, 170, 184, 0.16)",
    ambientBOuter: "rgba(78, 170, 184, 0)",
    faceInner: "rgba(119, 196, 203, 0.2)",
    faceOuter: "rgba(119, 196, 203, 0)",
  },
  {
    id: "poster",
    label: "Poster",
    fontScale: 1.22,
    lineHeightScale: 1.08,
    widthScale: 0.88,
    heightScale: 1.12,
    minSegmentScale: 0.9,
    pointerScale: 1.18,
    textColor: "rgba(255, 245, 234, 0.98)",
    pointerInner: "rgba(177, 128, 70, 0.34)",
    pointerOuter: "rgba(177, 128, 70, 0)",
    pointerAccentInner: "rgba(105, 163, 171, 0.18)",
    pointerAccentOuter: "rgba(105, 163, 171, 0)",
    ambientAInner: "rgba(120, 146, 170, 0.16)",
    ambientAOuter: "rgba(120, 146, 170, 0)",
    ambientBInner: "rgba(191, 157, 98, 0.15)",
    ambientBOuter: "rgba(191, 157, 98, 0)",
    faceInner: "rgba(201, 173, 121, 0.18)",
    faceOuter: "rgba(201, 173, 121, 0)",
  },
  {
    id: "kinetic",
    label: "Kinetic",
    fontScale: 0.94,
    lineHeightScale: 0.94,
    widthScale: 1.06,
    heightScale: 1.14,
    minSegmentScale: 1.04,
    pointerScale: 0.94,
    textColor: "rgba(238, 247, 250, 0.96)",
    pointerInner: "rgba(67, 167, 176, 0.3)",
    pointerOuter: "rgba(67, 167, 176, 0)",
    pointerAccentInner: "rgba(92, 142, 172, 0.16)",
    pointerAccentOuter: "rgba(92, 142, 172, 0)",
    ambientAInner: "rgba(81, 171, 178, 0.16)",
    ambientAOuter: "rgba(81, 171, 178, 0)",
    ambientBInner: "rgba(72, 116, 153, 0.16)",
    ambientBOuter: "rgba(72, 116, 153, 0)",
    faceInner: "rgba(118, 188, 168, 0.18)",
    faceOuter: "rgba(118, 188, 168, 0)",
  },
];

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
  if (orb.radius < 2) {
    return;
  }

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

function drawFacePreview(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  orb: VisualCircle
) {
  const diameter = orb.radius * 2;

  if (diameter < 8 || !video.videoWidth || !video.videoHeight) {
    return;
  }

  const sourceSize = Math.min(video.videoWidth, video.videoHeight);
  const sourceX = (video.videoWidth - sourceSize) / 2;
  const sourceY = (video.videoHeight - sourceSize) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius * 0.86, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(orb.x, orb.y);
  ctx.scale(-1, 1);
  ctx.drawImage(
    video,
    sourceX,
    sourceY,
    sourceSize,
    sourceSize,
    -diameter / 2,
    -diameter / 2,
    diameter,
    diameter
  );
  ctx.restore();

  const ring = ctx.createLinearGradient(
    orb.x - orb.radius,
    orb.y - orb.radius,
    orb.x + orb.radius,
    orb.y + orb.radius
  );
  ring.addColorStop(0, "rgba(255,255,255,0.9)");
  ring.addColorStop(1, "rgba(86,229,255,0.7)");

  ctx.save();
  ctx.strokeStyle = ring;
  ctx.lineWidth = Math.max(2, orb.radius * 0.06);
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function getHeroMetrics(width: number, height: number, preset: HeroPreset) {
  const mobile = width < 640;
  const compact = width < 980;

  const baseFontSize = mobile ? 25 : compact ? 30 : 34;
  const fontSize = Math.round(baseFontSize * preset.fontScale);
  const baseLineHeight = mobile ? 37 : compact ? 44 : 50;
  const baseContentWidth = mobile ? width - 32 : Math.min(width - 96, 980);
  const baseContentHeight = mobile ? Math.min(height * 0.54, 360) : Math.min(height * 0.62, 470);
  const baseMinSegmentWidth = mobile ? 86 : compact ? 110 : 132;

  return {
    font: `600 ${fontSize}px "Playfair Display"`,
    lineHeight: Math.round(baseLineHeight * preset.lineHeightScale),
    contentWidth: Math.min(width - 24, baseContentWidth * preset.widthScale),
    contentY: mobile ? Math.max(238, height * 0.29) : Math.max(280, height * 0.34),
    contentHeight: Math.min(height * 0.54, baseContentHeight * preset.heightScale),
    minSegmentWidth: baseMinSegmentWidth * preset.minSegmentScale,
    pointerRadius: clamp(
      Math.min(width, height) * (mobile ? 0.1 : 0.12) * preset.pointerScale,
      58,
      132
    ),
  };
}

function getCameraButtonText(
  status: FaceTrackerStatus,
  cameraRequested: boolean,
  inView: boolean
) {
  if (status === "loading-model" || status === "requesting-camera") {
    return "Starting Camera";
  }

  if (status === "ready") {
    return "Camera Live";
  }

  if (cameraRequested && !inView) {
    return "Open Hero to Start";
  }

  if (status === "blocked" || status === "error") {
    return "Retry Camera";
  }

  return "Enable Camera";
}

function pickRecordingMimeType() {
  if (typeof MediaRecorder === "undefined") {
    return null;
  }

  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];

  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? null;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export default function HeroCanvas() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const statusTimeoutRef = useRef<number | null>(null);
  const stopRecordingTimeoutRef = useRef<number | null>(null);
  const pointerTargetRef = useRef<VisualCircle>({
    x: 900,
    y: 320,
    radius: 110,
  });
  const pointerVisualRef = useRef<VisualCircle>({
    x: 900,
    y: 320,
    radius: 110,
  });
  const faceVisualRef = useRef<VisualCircle>({
    x: 0,
    y: 0,
    radius: 0,
  });
  const faceSnapshotRef = useRef<FaceTrackerSnapshot>({
    status: "idle",
    message: "Camera off. Enable it to add a face obstacle.",
    face: null,
  });
  const presetRef = useRef<HeroPreset>(HERO_PRESETS[0]);
  const pointerInteractedRef = useRef(false);
  const lastPointerMoveRef = useRef(0);
  const inView = useInView(sectionRef, "-18% 0px -18% 0px");
  const prefersReducedMotion = usePrefersReducedMotion();
  const [cameraRequested, setCameraRequested] = useState(false);
  const [shareStatus, setShareStatus] = useState("Record a short loop from the hero.");
  const [isRecording, setIsRecording] = useState(false);
  const [faceUi, setFaceUi] = useState<FaceUiState>({
    status: "idle",
    message: "Camera off. Enable it to add a face obstacle.",
  });
  const [activePresetId, setActivePresetId] = useState<HeroPresetId>("editorial");
  const recordingSupported =
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype;

  const showShareStatus = (message: string, persist = false) => {
    setShareStatus(message);

    if (statusTimeoutRef.current !== null) {
      window.clearTimeout(statusTimeoutRef.current);
      statusTimeoutRef.current = null;
    }

    if (!persist) {
      statusTimeoutRef.current = window.setTimeout(() => {
        setShareStatus("Record a short loop from the hero.");
        statusTimeoutRef.current = null;
      }, 3200);
    }
  };

  useEffect(() => {
    const nextPreset = HERO_PRESETS.find((preset) => preset.id === activePresetId);

    if (nextPreset) {
      presetRef.current = nextPreset;
    }
  }, [activePresetId]);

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
    return () => {
      if (statusTimeoutRef.current !== null) {
        window.clearTimeout(statusTimeoutRef.current);
      }

      if (stopRecordingTimeoutRef.current !== null) {
        window.clearTimeout(stopRecordingTimeoutRef.current);
      }

      const activeRecorder = activeRecorderRef.current;

      if (activeRecorder && activeRecorder.state !== "inactive") {
        activeRecorder.stop();
      }

      activeStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    const section = sectionRef.current;

    if (!section) {
      return;
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = section.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const metrics = getHeroMetrics(rect.width, rect.height, presetRef.current);

      pointerInteractedRef.current = true;
      lastPointerMoveRef.current = performance.now();

      pointerTargetRef.current = {
        x,
        y,
        radius: metrics.pointerRadius,
      };

      if (prefersReducedMotion) {
        section.style.setProperty("--parallax-x", "0px");
        section.style.setProperty("--parallax-y", "0px");
        return;
      }

      const parallaxX = ((x / rect.width) - 0.5) * 24;
      const parallaxY = ((y / rect.height) - 0.5) * 16;

      section.style.setProperty("--parallax-x", `${parallaxX.toFixed(2)}px`);
      section.style.setProperty("--parallax-y", `${parallaxY.toFixed(2)}px`);
    };

    const onPointerLeave = () => {
      const rect = section.getBoundingClientRect();
      const metrics = getHeroMetrics(rect.width, rect.height, presetRef.current);

      pointerTargetRef.current = {
        x: rect.width * 0.76,
        y: rect.height * 0.55,
        radius: metrics.pointerRadius,
      };

      section.style.setProperty("--parallax-x", "0px");
      section.style.setProperty("--parallax-y", "0px");
    };

    onPointerLeave();
    window.addEventListener("pointermove", onPointerMove);
    section.addEventListener("pointerleave", onPointerLeave);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      section.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [prefersReducedMotion]);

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
    let lastFpsMark = performance.now();
    let lastFrame = performance.now();
    let frames = 0;

    const render = (time: number) => {
      if (!active) {
        return;
      }

      const preset = presetRef.current;
      const { width, height, dpr } = resizeCanvas(canvas);
      const metrics = getHeroMetrics(width, height, preset);

      if (preparedFont !== metrics.font) {
        preparedFont = metrics.font;
      }

      const prepared = getPreparedText(HERO_TEXT, preparedFont);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#0b0b0f";
      ctx.fillRect(0, 0, width, height);

      const delta = Math.min(48, time - lastFrame);
      lastFrame = time;
      const motion = prefersReducedMotion ? 1 : delta / 16.67;
      const drift = prefersReducedMotion ? 0 : time * 0.001;
      const autoIdle = time - lastPointerMoveRef.current > 3600;

      if (!pointerInteractedRef.current || autoIdle) {
        const arcX = width * (0.52 + Math.sin(drift * 0.62) * 0.22);
        const arcY = height * (0.46 + Math.cos(drift * 0.48) * 0.14);
        pointerTargetRef.current = {
          x: arcX,
          y: arcY,
          radius: metrics.pointerRadius * (1 + Math.sin(drift * 0.95) * 0.08),
        };
      }

      const pointerTarget = pointerTargetRef.current;
      const pointerVisual = pointerVisualRef.current;

      pointerVisual.x = lerp(pointerVisual.x, pointerTarget.x, (prefersReducedMotion ? 1 : 0.11) * motion);
      pointerVisual.y = lerp(pointerVisual.y, pointerTarget.y, (prefersReducedMotion ? 1 : 0.11) * motion);
      pointerVisual.radius = lerp(
        pointerVisual.radius,
        pointerTarget.radius,
        (prefersReducedMotion ? 1 : 0.08) * motion
      );

      const faceVisual = faceVisualRef.current;
      const faceSnapshot = faceSnapshotRef.current;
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
        faceVisual.x = lerp(faceVisual.x, mappedFace.x, (prefersReducedMotion ? 1 : 0.12) * motion);
        faceVisual.y = lerp(faceVisual.y, mappedFace.y, (prefersReducedMotion ? 1 : 0.12) * motion);
        faceVisual.radius = lerp(
          faceVisual.radius,
          clamp(mappedFace.radius * 1.15, width < 640 ? 56 : 78, width < 640 ? 110 : 150),
          (prefersReducedMotion ? 1 : 0.12) * motion
        );
      } else {
        faceVisual.radius = lerp(faceVisual.radius, 0, (prefersReducedMotion ? 1 : 0.14) * motion);
      }

      drawOrb(
        ctx,
        {
          x: width * 0.18 + Math.sin(drift * 0.65) * 34,
          y: height * 0.2 + Math.cos(drift * 0.42) * 24,
          radius: Math.min(width, height) * 0.28,
        },
        preset.ambientAInner,
        preset.ambientAOuter
      );
      drawOrb(
        ctx,
        {
          x: width * 0.8 + Math.cos(drift * 0.5) * 30,
          y: height * 0.3 + Math.sin(drift * 0.38) * 42,
          radius: Math.min(width, height) * 0.23,
        },
        preset.ambientBInner,
        preset.ambientBOuter
      );
      drawOrb(ctx, pointerVisual, preset.pointerInner, preset.pointerOuter);
      drawOrb(
        ctx,
        {
          x: pointerVisual.x + (prefersReducedMotion ? 0 : 10),
          y: pointerVisual.y - (prefersReducedMotion ? 0 : 8),
          radius: pointerVisual.radius * 0.54,
        },
        preset.pointerAccentInner,
        preset.pointerAccentOuter
      );

      if (faceVisual.radius > 4) {
        drawOrb(ctx, faceVisual, preset.faceInner, preset.faceOuter);
      }

      const contentX = (width - metrics.contentWidth) / 2;
      const obstacles: CircleObstacle[] = [
        {
          x: pointerVisual.x,
          y: pointerVisual.y,
          radius: pointerVisual.radius,
        },
      ];

      if (faceVisual.radius > (width < 640 ? 24 : 36)) {
        obstacles.push({
          x: faceVisual.x,
          y: faceVisual.y,
          radius: faceVisual.radius,
        });
      }

      const layout = layoutFlowRows(prepared, {
        x: contentX,
        y: metrics.contentY,
        width: metrics.contentWidth,
        height: metrics.contentHeight,
        lineHeight: metrics.lineHeight,
        minSegmentWidth: metrics.minSegmentWidth,
      }, obstacles);

      ctx.font = metrics.font;
      ctx.fillStyle = preset.textColor;
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(22, 12, 42, 0.4)";
      ctx.shadowBlur = prefersReducedMotion ? 10 : 22;

      for (const row of layout.rows) {
        for (const textRun of row.textRuns) {
          ctx.fillText(textRun.text, textRun.x, row.y);
        }
      }

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pointerVisual.x, pointerVisual.y, 9, 0, Math.PI * 2);
      ctx.stroke();

      if (faceVisual.radius > (width < 640 ? 24 : 36)) {
        const faceVideo = getFaceTrackerVideo();

        if (faceVideo) {
          drawFacePreview(ctx, faceVideo, faceVisual);
        } else {
          ctx.strokeStyle = "rgba(77, 230, 255, 0.34)";
          ctx.beginPath();
          ctx.arc(faceVisual.x, faceVisual.y, faceVisual.radius * 0.66, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const fade = ctx.createLinearGradient(0, height * 0.7, 0, height);
      fade.addColorStop(0, "rgba(11, 11, 15, 0)");
      fade.addColorStop(1, "rgba(11, 11, 15, 0.8)");
      ctx.fillStyle = fade;
      ctx.fillRect(0, height * 0.68, width, height * 0.32);

      frames += 1;
      const elapsed = time - lastFpsMark;

      if (elapsed >= 300) {
        const fps = Math.round((frames * 1000) / elapsed);

        if (fpsRef.current) {
          const modeLabel = !pointerInteractedRef.current || autoIdle ? "auto" : "live";
          fpsRef.current.textContent = prefersReducedMotion
            ? `${fps} FPS · calm`
            : `${fps} FPS · ${modeLabel}`;
        }

        frames = 0;
        lastFpsMark = time;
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

  const cameraButtonText = getCameraButtonText(
    faceUi.status,
    cameraRequested,
    inView
  );
  const cameraPending = faceUi.status === "loading-model" || faceUi.status === "requesting-camera";
  const cameraActive = faceUi.status === "ready";
  const cameraHelperText = !cameraRequested && !cameraActive
    ? "Face detection stays off until you opt in."
    : cameraRequested && !inView && !cameraActive
      ? "Camera will start when the hero is back on screen."
      : prefersReducedMotion
        ? "Reduced motion is enabled. The hero stays interactive with calmer transitions."
        : "";

  const handleRecordLoop = async () => {
    const canvas = canvasRef.current;

    if (!canvas || !recordingSupported || isRecording) {
      showShareStatus("Loop recording is not available in this browser.");
      return;
    }

    const mimeType = pickRecordingMimeType();

    try {
      const stream = canvas.captureStream(60);
      activeStreamRef.current = stream;

      const recorder = mimeType
        ? new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: 8_000_000,
          })
        : new MediaRecorder(stream);

      activeRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      const blobPromise = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => {
          reject(new Error("Recording failed"));
        };

        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" }));
        };
      });

      recorder.start();
      setIsRecording(true);
      showShareStatus("Recording a 4 second loop…", true);

      stopRecordingTimeoutRef.current = window.setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, 4000);

      const blob = await blobPromise;
      downloadBlob(blob, `pretext-loop-${Date.now()}.webm`);
      showShareStatus("Loop saved as WebM.");
    } catch {
      showShareStatus("Loop recording failed.");
    } finally {
      setIsRecording(false);

      if (stopRecordingTimeoutRef.current !== null) {
        window.clearTimeout(stopRecordingTimeoutRef.current);
        stopRecordingTimeoutRef.current = null;
      }

      activeStreamRef.current?.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
      activeRecorderRef.current = null;
    }
  };

  return (
    <section
      aria-describedby="hero-description"
      id="hero"
      ref={sectionRef}
      className="relative min-h-screen overflow-hidden"
      style={
        {
          "--parallax-x": "0px",
          "--parallax-y": "0px",
        } as CSSProperties
      }
    >
      <h1 className="sr-only">Pretext interactive layout demo</h1>
      <p
        className="sr-only"
        id="hero-description"
      >
        A fullscreen canvas demo where editorial text flows around your cursor and,
        when enabled, a live face-detection obstacle from your camera. Reduced-motion
        settings are respected.
      </p>

      <canvas
        aria-hidden="true"
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
      />
      <div className="hero-noise" />

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.06),transparent_45%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[280px] bg-[linear-gradient(180deg,rgba(8,12,16,0.9),rgba(8,12,16,0.55),rgba(8,12,16,0))]" />

      <div className="absolute inset-x-0 top-0 z-10 flex flex-col gap-6 px-6 pb-6 pt-6 sm:px-8 lg:px-12">
        <div className="flex items-start justify-between gap-4">
          <div
            className="pointer-events-none space-y-3"
            style={{
              transform: `translate3d(${prefersReducedMotion ? "0px" : "calc(var(--parallax-x) * -0.2)"}, ${prefersReducedMotion ? "0px" : "calc(var(--parallax-y) * -0.2)"}, 0)`,
            }}
          >
            <div className="flex items-center gap-3">
              <div className="h-3 w-3 rounded-full bg-cyan-300 shadow-[0_0_30px_rgba(80,220,255,0.8)]" />
              <span className="font-display text-2xl font-semibold tracking-[0.08em] text-white">
                Pretext
              </span>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-white/65">
              <span className="surface-panel rounded-full px-3 py-1.5">
                <span ref={fpsRef}>0 FPS</span>
              </span>
              <span
                aria-live="polite"
                className="surface-panel rounded-full px-3 py-1.5"
              >
                {faceUi.message}
              </span>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap justify-end gap-3">
            <button
              className={`${cameraActive ? "button-solid" : "button-ghost"} ${cameraPending ? "opacity-80" : ""}`}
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
            <a
              className="button-ghost"
              href="#how-it-works"
            >
              View Code
            </a>
            <a
              className="button-ghost"
              href="https://github.com/sachinkasana/pretext-demo"
              rel="noreferrer"
              target="_blank"
            >
              GitHub
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {HERO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                    activePresetId === preset.id
                      ? "bg-white text-black"
                      : "surface-panel text-white/78"
                  }`}
                  onClick={() => {
                    setActivePresetId(preset.id);
                  }}
                  type="button"
                >
                  {preset.label}
                </button>
              ))}
              <button
                className="surface-panel rounded-full px-4 py-2 text-sm font-medium text-white/78"
                onClick={() => {
                  pointerInteractedRef.current = false;
                  lastPointerMoveRef.current = 0;
                }}
                type="button"
              >
                Replay Demo
              </button>
            </div>

            {cameraHelperText ? (
              <div className="max-w-md text-sm leading-6 text-white/60">
                {cameraHelperText}
              </div>
            ) : null}
          </div>

          <div className="pointer-events-auto flex max-w-xl flex-col items-start gap-3 lg:items-end">
            <div className="flex flex-wrap gap-3">
              <button
                className="button-ghost"
                disabled={!recordingSupported || isRecording}
                onClick={() => {
                  void handleRecordLoop();
                }}
                type="button"
              >
                {isRecording ? "Recording…" : "Record 4s Loop"}
              </button>
            </div>
            <p
              aria-live="polite"
              className="max-w-sm text-sm leading-6 text-white/60 lg:text-right"
            >
              {recordingSupported
                ? shareStatus
                : "Loop recording depends on MediaRecorder support."}
            </p>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-6">
        <div
          className="surface-panel rounded-full px-5 py-3 text-sm font-medium text-white/82"
          style={{
            transform: `translate3d(${prefersReducedMotion ? "0px" : "calc(var(--parallax-x) * 0.16)"}, ${prefersReducedMotion ? "0px" : "calc(var(--parallax-y) * 0.16)"}, 0)`,
          }}
        >
          Move your cursor or face {"\u2192"}
        </div>
      </div>
    </section>
  );
}
