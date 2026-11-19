"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { scanBody, scanFramingReport } from "@/lib/body-scan";
import { useHydrated } from "@/lib/store";
import { ScanCamera } from "./ScanCamera";
import { ScanMeasurements } from "./ScanMeasurements";
import { Button, Card, SectionTitle } from "./ui";

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

export function BodyScan() {
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState<string>();
  const [outline, setOutline] = useState<ImageData>();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [manualMeasurements, setManualMeasurements] = useState(false);
  const hydrated = useHydrated();
  const measurements = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (outline) overlay.current?.getContext("2d")?.putImageData(outline, 0, 0);
  }, [outline, cameraOpen]);

  const showMeasurements = hydrated && !cameraOpen && (!!outline || manualMeasurements);
  const report = useMemo(() => outline && scanFramingReport(outline), [outline]);
  useEffect(() => {
    if ((outline || manualMeasurements) && showMeasurements) {
      measurements.current?.scrollIntoView({ block: "start" });
    }
  }, [outline, manualMeasurements, showMeasurements]);

  const showPhoto = useCallback((photo: Blob, capturedOutline?: ImageData) => {
    setError(undefined);
    setOutline(capturedOutline);
    setImageReady(false);
    setPreview(URL.createObjectURL(photo));
    setCameraOpen(false);
  }, []);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    if (file.size > MAX_PHOTO_BYTES || !file.type.startsWith("image/")) {
      setError("Choose an image under 20 MB.");
      return;
    }

    showPhoto(file);
  }

  async function scanPhoto() {
    const currentImage = image.current;
    if (!currentImage || !imageReady || scanning) return;

    setScanning(true);
    setError(undefined);
    setOutline(undefined);
    try {
      const detected = await scanBody(currentImage);
      if (detected) {
        setOutline(detected);
      } else {
        setError("I couldn’t see your whole body. Use a recent, well-lit photo with your head and both feet visible and space around you.");
      }
    } catch {
      setError("Pose scanning is unavailable. Check your connection and try again, or use your measurements.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <>
      <Card>
        <SectionTitle hint="Your photo stays on this device and is cleared when you leave this screen.">
          Full-body photo
        </SectionTitle>
        <input ref={picker} type="file" accept="image/*" hidden onChange={choosePhoto} />
        {cameraOpen ? <ScanCamera onCapture={showPhoto} onClose={() => setCameraOpen(false)} /> : null}
        {preview && !cameraOpen ? (
          <div className="relative mb-4 table max-w-full">
            {/* The browser-local blob URL needs no image optimizer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={preview}
              ref={image}
              src={preview}
              alt="Your full-body photo preview"
              className="block max-h-[55vh] max-w-full rounded-xl"
              onLoad={() => setImageReady(true)}
              onError={() => {
                setPreview(undefined);
                setImageReady(false);
                setOutline(undefined);
                setError("This image could not be opened. Try a JPEG or PNG.");
              }}
            />
            {outline ? (
              <canvas
                ref={overlay}
                width={outline.width}
                height={outline.height}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
            ) : null}
          </div>
        ) : null}
        <p role="status" className="text-sm text-ink-soft">
          {scanning ? "Scanning body outline…" : outline && !cameraOpen ? "Full-body outline detected." : null}
        </p>
        {error ? <p role="alert" className="mb-3 text-sm text-danger">{error}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          {!cameraOpen ? (
            <Button type="button" disabled={scanning} onClick={() => {
              setError(undefined);
              setCameraOpen(true);
            }}>
              Take photo
            </Button>
          ) : null}
          {!cameraOpen ? (
            <Button type="button" variant="secondary" disabled={scanning} onClick={() => picker.current?.click()}>
              Choose photo
            </Button>
          ) : null}
          {preview && imageReady && !cameraOpen ? (
            <Button type="button" disabled={scanning} onClick={scanPhoto}>Scan body outline</Button>
          ) : null}
          {preview && !cameraOpen ? (
            <Button type="button" variant="ghost" disabled={scanning} onClick={() => {
              setImageReady(false);
              setOutline(undefined);
              setPreview(undefined);
              setError(undefined);
            }}>
              Remove photo
            </Button>
          ) : null}
        </div>
      </Card>

      {showMeasurements ? (
        <div ref={measurements} className="scroll-mt-4">
          <ScanMeasurements key={preview ?? "manual"} report={report} photo={preview} />
        </div>
      ) : null}
      {hydrated && !showMeasurements && !cameraOpen ? (
        <Button type="button" variant="secondary" onClick={() => setManualMeasurements(true)}>
          Enter my measurements manually
        </Button>
      ) : null}
    </>
  );
}
