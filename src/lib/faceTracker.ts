export type FaceTrackerStatus =
  | "idle"
  | "loading-model"
  | "requesting-camera"
  | "ready"
  | "blocked"
  | "unsupported"
  | "missing-models"
  | "error";

export type NormalizedFace = {
  x: number;
  y: number;
  radius: number;
};

export type FaceTrackerSnapshot = {
  status: FaceTrackerStatus;
  message: string;
  face: NormalizedFace | null;
};

type Listener = (snapshot: FaceTrackerSnapshot) => void;
type FaceApiModule = typeof import("face-api.js");

type NativeFaceDetectorOptions = {
  fastMode?: boolean;
  maxDetectedFaces?: number;
};

type DetectedFaceLike = {
  boundingBox: DOMRectReadOnly | DOMRect;
};

type NativeFaceDetectorInstance = {
  detect(input: CanvasImageSource): Promise<DetectedFaceLike[]>;
};

type NativeFaceDetectorConstructor = new (
  options?: NativeFaceDetectorOptions
) => NativeFaceDetectorInstance;

type FaceDetectorWindow = Window &
  typeof globalThis & {
    FaceDetector?: NativeFaceDetectorConstructor;
  };

type DetectorMode = "native" | "face-api";

const listeners = new Set<Listener>();

let snapshot: FaceTrackerSnapshot = {
  status: "idle",
  message: "Camera off. Enable it to add a face obstacle.",
  face: null,
};

let startPromise: Promise<void> | null = null;
let video: HTMLVideoElement | null = null;
let loopHandle: number | null = null;
let detectorMode: DetectorMode | null = null;
let nativeDetector: NativeFaceDetectorInstance | null = null;
let faceApiModulePromise: Promise<FaceApiModule> | null = null;
let faceApiModule: FaceApiModule | null = null;

function emit(next: FaceTrackerSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener(snapshot));
}

function update(partial: Partial<FaceTrackerSnapshot>) {
  emit({
    ...snapshot,
    ...partial,
  });
}

function getFaceDetectorConstructor() {
  return (window as FaceDetectorWindow).FaceDetector;
}

async function loadFaceApiModule() {
  if (!faceApiModulePromise) {
    faceApiModulePromise = (async () => {
      await import("@tensorflow/tfjs");
      return import("face-api.js");
    })();
  }

  faceApiModule = await faceApiModulePromise;
  return faceApiModule;
}

async function createVideoElement() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: "user",
      width: { ideal: 960 },
      height: { ideal: 540 },
    },
    audio: false,
  });

  const nextVideo = document.createElement("video");
  nextVideo.autoplay = true;
  nextVideo.muted = true;
  nextVideo.playsInline = true;
  nextVideo.srcObject = stream;

  await nextVideo.play();
  video = nextVideo;
}

function scheduleNextDetection() {
  loopHandle = window.setTimeout(() => {
    void detectFace();
  }, 140);
}

function publishFace(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  videoWidth: number,
  videoHeight: number
) {
  const size = Math.max(width, height);

  update({
    status: "ready",
    message: detectorMode === "face-api" ? "Face obstacle active · fallback detector" : "Face obstacle active",
    face: {
      x: 1 - centerX / videoWidth,
      y: centerY / videoHeight,
      radius: Math.min(0.24, size / Math.min(videoWidth, videoHeight)),
    },
  });
}

async function detectWithNative() {
  if (!video || !nativeDetector) {
    return;
  }

  const detections = await nativeDetector.detect(video);
  const detection = detections[0];

  if (detection && video.videoWidth && video.videoHeight) {
    const { x, y, width, height } = detection.boundingBox;

    publishFace(
      x + width / 2,
      y + height / 2,
      width,
      height,
      video.videoWidth,
      video.videoHeight
    );
    return;
  }

  update({
    status: "ready",
    message: detectorMode === "face-api" ? "Camera ready. Move closer to lock on. · fallback detector" : "Camera ready. Move closer to lock on.",
    face: null,
  });
}

async function detectWithFaceApi() {
  if (!video || !faceApiModule) {
    return;
  }

  const detection = await faceApiModule.detectSingleFace(
    video,
    new faceApiModule.TinyFaceDetectorOptions({
      inputSize: 224,
      scoreThreshold: 0.42,
    })
  );

  if (detection && video.videoWidth && video.videoHeight) {
    const { x, y, width, height } = detection.box;

    publishFace(
      x + width / 2,
      y + height / 2,
      width,
      height,
      video.videoWidth,
      video.videoHeight
    );
    return;
  }

  update({
    status: "ready",
    message: "Camera ready. Move closer to lock on. · fallback detector",
    face: null,
  });
}

async function detectFace() {
  if (!video || !detectorMode) {
    return;
  }

  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    scheduleNextDetection();
    return;
  }

  try {
    if (detectorMode === "native") {
      await detectWithNative();
    } else {
      await detectWithFaceApi();
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Face detection failed";

    update({
      status: "error",
      message,
      face: null,
    });

    startPromise = null;
    return;
  }

  scheduleNextDetection();
}

async function initializeDetector() {
  const FaceDetectorConstructor = getFaceDetectorConstructor();

  if (FaceDetectorConstructor) {
    try {
      nativeDetector = new FaceDetectorConstructor({
        fastMode: true,
        maxDetectedFaces: 1,
      });
      detectorMode = "native";
      return;
    } catch {
      nativeDetector = null;
    }
  }

  update({
    status: "loading-model",
    message: "Loading fallback face detector",
    face: null,
  });

  try {
    const faceapi = await loadFaceApiModule();
    await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
    detectorMode = "face-api";
  } catch {
    detectorMode = null;
    emit({
      status: "missing-models",
      message: "Fallback face detector could not load",
      face: null,
    });
    startPromise = null;
  }
}

export async function ensureFaceTracker() {
  if (typeof window === "undefined") {
    return;
  }

  if (startPromise) {
    return startPromise;
  }

  startPromise = (async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      emit({
        status: "unsupported",
        message: "Camera access is not supported in this browser",
        face: null,
      });
      startPromise = null;
      return;
    }

    emit({
      status: "loading-model",
      message: "Starting face detector",
      face: null,
    });

    await initializeDetector();

    if (!detectorMode) {
      if (snapshot.status !== "missing-models") {
        emit({
          status: "unsupported",
          message: "Face detection is not available in this browser",
          face: null,
        });
      }
      startPromise = null;
      return;
    }

    emit({
      status: "requesting-camera",
      message: "Waiting for camera permission",
      face: null,
    });

    try {
      await createVideoElement();
    } catch {
      emit({
        status: "blocked",
        message: "Camera permission denied",
        face: null,
      });
      startPromise = null;
      return;
    }

    emit({
      status: "ready",
      message: detectorMode === "face-api" ? "Camera connected · fallback detector" : "Camera connected",
      face: null,
    });

    void detectFace();
  })();

  return startPromise;
}

export function subscribeFaceTracker(listener: Listener) {
  listeners.add(listener);
  listener(snapshot);

  return () => {
    listeners.delete(listener);
  };
}

export function getFaceTrackerVideo() {
  return video;
}

export function disposeFaceTracker() {
  if (loopHandle !== null) {
    window.clearTimeout(loopHandle);
    loopHandle = null;
  }

  if (video?.srcObject instanceof MediaStream) {
    video.srcObject.getTracks().forEach((track) => track.stop());
  }

  video = null;
  detectorMode = null;
  nativeDetector = null;
  startPromise = null;
  emit({
    status: "idle",
    message: "Camera off. Enable it to add a face obstacle.",
    face: null,
  });
}
