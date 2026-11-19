"use client";

import { useState } from "react";
import { estimateHeightRange } from "@/lib/body-scan";
import { MEASUREMENT_BOUNDS } from "@/lib/onboarding";
import { Button } from "./ui";

export function ScanHeightEstimate({
  photo,
  bodyFraction,
  onUseEstimate,
}: {
  photo: string;
  bodyFraction: number;
  onUseEstimate: (height: number) => void;
}) {
  const [referenceCm, setReferenceCm] = useState("");
  const [top, setTop] = useState<number>();
  const [bottom, setBottom] = useState<number>();
  const [sameDistance, setSameDistance] = useState(false);
  const markTop = top === undefined || bottom !== undefined;
  const estimate = sameDistance && top !== undefined && bottom !== undefined
    ? estimateHeightRange(bodyFraction, top, bottom, Number(referenceCm))
    : undefined;
  const midpoint = estimate && Math.round((estimate.min + estimate.max) / 2);

  return (
    <details className="mb-5 rounded-xl border border-border p-4 text-sm text-ink-soft">
      <summary className="cursor-pointer font-semibold text-brand">Estimate height from this photo</summary>
      <div className="mt-3 space-y-3">
        <p>Use a level, head-to-feet photo taken barefoot. Place a measured upright object, such as a metre stick, beside you at the same distance from the camera. Keep both ends visible.</p>
        <label className="block font-medium text-ink">
          Reference length (cm)
          <input
            className="mt-1 block min-h-12 w-full max-w-xs rounded-xl border border-border bg-bg px-3"
            type="number"
            inputMode="decimal"
            min={50}
            max={250}
            value={referenceCm}
            onChange={(event) => setReferenceCm(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="relative block max-w-full cursor-crosshair overflow-hidden rounded-xl"
          aria-label={markTop ? "Mark the top of the reference object" : "Mark the bottom of the reference object"}
          onClick={(event) => {
            if (event.detail === 0) return;
            const box = event.currentTarget.getBoundingClientRect();
            const position = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
            if (markTop) {
              setTop(position);
              setBottom(undefined);
            } else {
              setBottom(position);
            }
          }}
        >
          {/* The photo is a browser-local blob and never uses the image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Full-body photo for marking the reference object" className="block max-h-96 max-w-full" />
          {top !== undefined ? <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-cyan-400" style={{ top: `${top * 100}%` }} /> : null}
          {bottom !== undefined ? <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-amber-400" style={{ top: `${bottom * 100}%` }} /> : null}
        </button>
        <p role="status">{top === undefined ? "Tap the top of the reference." : bottom === undefined ? "Now tap the bottom of the reference." : "Reference marked. Tap again to start over."}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>
            Adjust top marker
            <input type="range" min={0} max={100} step={0.5} value={(top ?? 0.25) * 100} onChange={(event) => setTop(Number(event.target.value) / 100)} />
          </label>
          <label>
            Adjust bottom marker
            <input type="range" min={0} max={100} step={0.5} value={(bottom ?? 0.75) * 100} onChange={(event) => setBottom(Number(event.target.value) / 100)} />
          </label>
        </div>
        <label className="flex items-start gap-2">
          <input className="mt-0.5" type="checkbox" checked={sameDistance} onChange={(event) => setSameDistance(event.target.checked)} />
          I measured this reference and it was upright beside me at the same distance from the camera.
        </label>
        {sameDistance && top !== undefined && bottom !== undefined && referenceCm && !estimate ? (
          <p role="status">Check the marker order and enter a length from 50 to 250 cm. The reference should fill at least a quarter of the photo’s height.</p>
        ) : null}
        {estimate ? (
          <div className="space-y-2">
            <p role="status" className="font-semibold text-ink">Rough height estimate: {estimate.min}–{estimate.max} cm</p>
            <p>Camera tilt and the position of the reference can shift this range. Confirm with a tape measure if you can.</p>
            {midpoint !== undefined && midpoint >= MEASUREMENT_BOUNDS.height.min && midpoint <= MEASUREMENT_BOUNDS.height.max ? (
              <Button type="button" variant="secondary" onClick={() => onUseEstimate(midpoint)}>Use estimate in height field</Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}
