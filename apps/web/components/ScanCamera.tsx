"use client";

import { useEffect, useRef, useState } from "react";
import { bodyOutline, cameraFraming, captureCountdown, createBodyDetector, scanFrameSize } from "@/lib/body-scan";
import { Button } from "./ui";

const FRAME_INTERVAL_MS = 250;
const MAX_FRAME_GAP_MS = 1000;
const FRAME_EDGE = 640;
const WAITING_FOR_BODY = "Stand in the guide with your head and both feet visible.";

export function ScanCamera({
  onCapture,
  onClose,
}: {
  onCapture: (photo: Blob, outline: ImageData) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [instruction, setInstruction] = useState("Opening camera…");
  const [seconds, setSeconds] = useState<number>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const player = video.current;
    const devices = navigator.mediaDevices;
    if (!devices?.getUserMedia || !player) {
      setError("Live camera needs a secure page and a supported browser. You can choose a photo instead.");
      return;
    }

    let closed = false;
    let stream: MediaStream | undefined;
    let detector: Awaited<ReturnType<typeof createBodyDetector>> | undefined;
    let frameRequest = 0;
    let stableSince: number | undefined;
    let lastSample = -Infinity;
    let lastVideoTime = -1;

    const frame = document.createElement("canvas");
    const context = frame.getContext("2d");
    if (!context) {
      setError("Couldn’t read camera frames. Try choosing a photo instead.");
      return;
    }

    function stop() {
      cancelAnimationFrame(frameRequest);
      stream?.getTracks().forEach((track) => track.stop());
      detector?.close();
      detector = undefined;
    }

    function reset(message: string) {
      stableSince = undefined;
      setSeconds(undefined);
      setInstruction(message);
    }

    function fail(message: string) {
      stop();
      setSeconds(undefined);
      setError(message);
    }

    function watch(now: number) {
      if (!player || !detector || !context || closed) return;
      if (now - lastSample > MAX_FRAME_GAP_MS && stableSince !== undefined) reset(WAITING_FOR_BODY);
      if (
        document.hidden || player.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !player.videoWidth || !player.videoHeight ||
        player.currentTime === lastVideoTime || now - lastSample < FRAME_INTERVAL_MS
      ) {
        frameRequest = requestAnimationFrame(watch);
        return;
      }

      lastSample = now;
      lastVideoTime = player.currentTime;
      const { width, height } = scanFrameSize(player.videoWidth, player.videoHeight, FRAME_EDGE);
      if (frame.width !== width || frame.height !== height) {
        frame.width = width;
        frame.height = height;
        reset(WAITING_FOR_BODY);
      }
      let outline: ImageData | undefined;
      try {
        context.drawImage(player, 0, 0, width, height);
        detector.detectForVideo(frame, now, ({ landmarks: [pose], segmentationMasks }) => {
          const guidance = cameraFraming(pose);
          if (guidance) {
            reset(guidance);
            return;
          }

          stableSince ??= now;
          const remaining = captureCountdown(stableSince, now);
          if (remaining > 0) {
            setInstruction("Hold still. Capturing automatically.");
            setSeconds(remaining);
            return;
          }

          const mask = segmentationMasks?.[0];
          outline = mask && bodyOutline(mask.getAsFloat32Array(), mask.width, mask.height);
          if (!outline) reset("Leave a little more space around your body.");
        });
      } catch {
        fail("Live scanning stopped. Close the camera and try again, or choose a photo.");
        return;
      }

      if (!outline) {
        frameRequest = requestAnimationFrame(watch);
        return;
      }

      const capturedOutline = outline;
      setSeconds(undefined);
      setInstruction("Capturing photo…");
      stop();
      frame.toBlob((photo) => {
        if (closed) return;
        if (photo) onCapture(photo, capturedOutline);
        else fail("Couldn’t capture the photo. Try choosing a photo instead.");
      }, "image/jpeg", 0.9);
    }

    function resetWhenHidden() {
      if (document.hidden) reset(WAITING_FOR_BODY);
    }

    document.addEventListener("visibilitychange", resetWhenHidden);
    void devices.getUserMedia({
      audio: false,
      video: { facingMode: facing === "user" ? { exact: "user" } : { ideal: "environment" } },
    }).then(async (opened) => {
      if (closed) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = opened;
      player.srcObject = opened;
      await player.play();
      if (closed) return;

      setInstruction("Loading the body scanner…");
      const loaded = await createBodyDetector("VIDEO");
      if (closed) {
        loaded.close();
        return;
      }

      detector = loaded;
      setInstruction(WAITING_FOR_BODY);
      frameRequest = requestAnimationFrame(watch);
    }).catch((cause: unknown) => {
      if (closed) return;
      const missingFrontCamera = facing === "user" && cause instanceof DOMException &&
        (cause.name === "OverconstrainedError" || cause.name === "NotFoundError");
      if (stream) {
        fail("Couldn’t start live scanning. Check your connection or choose a photo.");
      } else if (missingFrontCamera) {
        fail("The front camera is unavailable. Switch back or choose a photo.");
      } else {
        fail("Couldn’t open the camera. Check camera permissions or choose a photo.");
      }
    });

    return () => {
      closed = true;
      stop();
      document.removeEventListener("visibilitychange", resetWhenHidden);
      player.srcObject = null;
    };
  }, [facing, onCapture]);

  return (
    <div className="space-y-3">
      <div className="flex justify-center overflow-hidden rounded-xl bg-black">
        <div className="relative max-w-full">
          <video
            ref={video}
            muted
            playsInline
            className="block max-h-[55vh] max-w-full"
            aria-label="Live camera preview"
          />
          {!error ? (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-[15%] inset-y-[5%] rounded-2xl border-2 ${
                seconds === undefined ? "border-dashed border-white/80" : "border-emerald-400"
              }`}
            />
          ) : null}
          {seconds !== undefined ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="grid size-16 place-items-center rounded-full bg-black/70 text-3xl font-semibold text-white">
                {seconds}
              </span>
            </div>
          ) : null}
        </div>
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : (
        <p role="status" className="text-sm text-ink-soft">
          {instruction}{seconds !== undefined ? ` ${seconds} seconds left.` : null}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => {
          setSeconds(undefined);
          setError(undefined);
          setInstruction("Opening camera…");
          setFacing(facing === "environment" ? "user" : "environment");
        }}>
          {facing === "environment" ? "Switch to front camera" : "Switch to rear camera"}
        </Button>
        <Button type="button" variant="secondary" onClick={onClose}>Close camera</Button>
      </div>
    </div>
  );
}
