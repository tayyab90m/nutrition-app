import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

const WASM_DIR = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const MAX_IMAGE_EDGE = 1024;
const MASK_THRESHOLD = 0.5;

// Require the face, shoulders, hips, heels, and toes on both sides.
const REQUIRED_LANDMARKS = [0, 11, 12, 23, 24, 29, 30, 31, 32];

function isInFrame(point: NormalizedLandmark | undefined): boolean {
  return !!point && point.visibility >= 0.5 &&
    point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1;
}

export function cameraFraming(pose: NormalizedLandmark[] | undefined): string | undefined {
  if (!pose || !REQUIRED_LANDMARKS.every((index) => isInFrame(pose[index]))) {
    return "Get your head and both feet in view.";
  }

  const head = pose[0]!;
  const feet = [pose[29]!, pose[30]!, pose[31]!, pose[32]!];
  const bottom = Math.max(...feet.map((point) => point.y));
  if (head.y < 0.1 || bottom > 0.94) return "Step back and leave space above your head and below your feet.";
  if (bottom - head.y < 0.46) return "Move a little closer.";

  const center = (pose[11]!.x + pose[12]!.x + pose[23]!.x + pose[24]!.x) / 4;
  if (center < 0.35 || center > 0.65) return "Move toward the center of the guide.";
}

export function captureCountdown(startedAt: number, now: number): number {
  return Math.max(0, Math.ceil((5000 - (now - startedAt)) / 1000));
}

export function scanFrameSize(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    // MediaPipe can abort when copying padded float mask rows. Align the
    // input width so the output mask's four-byte pixels have no row padding.
    width: Math.max(4, Math.round(width * scale / 4) * 4),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function scanFramingReport({ data, width, height }: ImageData) {
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;

  for (let pixel = 0; pixel < width * height; pixel++) {
    if (!data[pixel * 4 + 3]) continue;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    left = Math.min(left, x);
    right = Math.max(right, x);
  }

  if (bottom < top) return undefined;
  const bodyFraction = (bottom - top + 1) / height;
  const min = Math.floor(bodyFraction * 20) * 5;
  const center = (left + right + 1) / (2 * width);
  return { min, max: Math.min(100, min + 5), centered: center >= 0.35 && center <= 0.65, bodyFraction };
}

export function estimateHeightRange(bodyFraction: number, top: number, bottom: number, referenceCm: number) {
  const referenceFraction = bottom - top;
  if (
    ![bodyFraction, top, bottom, referenceCm].every(Number.isFinite) ||
    bodyFraction <= 0.1 || bodyFraction > 1 || top < 0 || bottom > 1 ||
    referenceCm < 50 || referenceCm > 250 || referenceFraction < 0.25
  ) return undefined;

  // Allow for imprecision at both ends of each span. This is not a validated
  // error bound and does not correct for camera tilt or different depths.
  const tolerance = 0.02;
  const low = referenceCm * (bodyFraction - tolerance) / (referenceFraction + tolerance);
  const high = referenceCm * (bodyFraction + tolerance) / (referenceFraction - tolerance);
  return { min: Math.floor(low / 5) * 5, max: Math.ceil(high / 5) * 5 };
}

export function bodyOutline(mask: Float32Array, width: number, height: number): ImageData | undefined {
  const pixels = new Uint8ClampedArray(width * height * 4);
  let hasOutline = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      if (mask[index]! < MASK_THRESHOLD) continue;

      // Check the silhouette itself for cropping beyond the tracked joints.
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return undefined;

      if (
        mask[index - 1]! < MASK_THRESHOLD || mask[index + 1]! < MASK_THRESHOLD ||
        mask[index - width]! < MASK_THRESHOLD || mask[index + width]! < MASK_THRESHOLD
      ) {
        pixels.set([79, 255, 176, 255], index * 4);
        hasOutline = true;
      }
    }
  }

  return hasOutline ? new ImageData(pixels, width, height) : undefined;
}

export async function createBodyDetector(runningMode: "IMAGE" | "VIDEO") {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const vision = await FilesetResolver.forVisionTasks(WASM_DIR);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
    runningMode,
    outputSegmentationMasks: true,
    numPoses: 1,
  });
}

export async function scanBody(image: HTMLImageElement): Promise<ImageData | undefined> {
  const detector = await createBodyDetector("IMAGE");

  try {
    const { width, height } = scanFrameSize(image.naturalWidth, image.naturalHeight, MAX_IMAGE_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let outline: ImageData | undefined;
    detector.detect(canvas, ({ landmarks: [pose], segmentationMasks }) => {
      const mask = segmentationMasks?.[0];
      if (mask && pose && REQUIRED_LANDMARKS.every((index) => isInFrame(pose[index]))) {
        outline = bodyOutline(mask.getAsFloat32Array(), mask.width, mask.height);
      }
    });
    return outline;
  } finally {
    detector.close();
  }
}
