import { afterEach, expect, it, vi } from "vitest";
import { bodyOutline, cameraFraming, captureCountdown, estimateHeightRange, scanFrameSize, scanFramingReport } from "./body-scan";

afterEach(() => vi.unstubAllGlobals());

it("aligns photo and video mask widths without increasing the frame size limit", () => {
  expect(scanFrameSize(638, 1000, 1024)).toEqual({ width: 640, height: 1000 });
  expect(scanFrameSize(1920, 1080, 640)).toEqual({ width: 640, height: 360 });
});

it("draws the perimeter of the segmented body and leaves its interior transparent", () => {
  vi.stubGlobal("ImageData", class {
    constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
  });

  const mask = new Float32Array([
    0, 0, 0, 0, 0,
    0, 1, 1, 1, 0,
    0, 1, 1, 1, 0,
    0, 1, 1, 1, 0,
    0, 0, 0, 0, 0,
  ]);
  const outline = bodyOutline(mask, 5, 5);
  expect(outline?.data.filter((value, i) => i % 4 === 3 && value === 255)).toHaveLength(8);
  expect(outline?.data[12 * 4 + 3]).toBe(0);
  expect(outline && scanFramingReport(outline)).toEqual({ min: 60, max: 65, centered: true, bodyFraction: 0.6 });
});

it("estimates a range when a measured reference fills half the photo", () => {
  expect(estimateHeightRange(0.75, 0.25, 0.75, 100)).toEqual({ min: 140, max: 165 });
});

it("requires a measured reference with correctly ordered, well-separated markers", () => {
  expect(estimateHeightRange(0.75, 0.25, 0.75, 0)).toBeUndefined();
  expect(estimateHeightRange(0.75, 0.75, 0.25, 100)).toBeUndefined();
  expect(estimateHeightRange(0.75, 0.25, 0.4, 100)).toBeUndefined();
});

it("rejects a silhouette that runs out of the photo", () => {
  expect(bodyOutline(new Float32Array([
    0, 1, 0,
    0, 1, 0,
    0, 0, 0,
  ]), 3, 3)).toBeUndefined();
});

it("only starts a countdown for a full-body pose centered in the guide", () => {
  const pose = Array.from({ length: 33 }, (_, index) => ({
    x: 0.5,
    y: index === 0 ? 0.17 : index >= 29 ? 0.88 : 0.45,
    z: 0,
    visibility: 1,
  }));
  expect(cameraFraming(pose)).toBeUndefined();
  expect(cameraFraming(pose.map((point) => ({ ...point, x: 0.8 })))).toMatch(/center/);
  pose[32]!.visibility = 0.2;
  expect(cameraFraming(pose)).toMatch(/both feet/);
});

it("requires five full seconds before capturing", () => {
  expect(captureCountdown(1000, 1000)).toBe(5);
  expect(captureCountdown(1000, 5999)).toBe(1);
  expect(captureCountdown(1000, 6000)).toBe(0);
  expect(captureCountdown(4000, 6000)).toBe(3);
});
