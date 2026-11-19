import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { StepControl } from "@/components/StepControl";
import { emptyDraft, stepById } from "./onboarding";

it.each([
  ["height", 170],
  ["weight", 70],
] as const)("requires an entered %s and only prefills an existing answer", (id, savedValue) => {
  const step = stepById(id);
  if (!step) throw new Error(`Missing step ${id}`);
  const props = { input: step.input(emptyDraft("PK")), onSubmit: () => {} };
  const blank = renderToStaticMarkup(createElement(StepControl, props));
  expect(blank).toContain('value=""');
  expect(blank).toContain('disabled=""');
  expect(step.answerLabel(null, emptyDraft("PK"))).not.toContain(String(savedValue));

  const saved = renderToStaticMarkup(createElement(StepControl, { ...props, initial: savedValue }));
  expect(saved).toContain(`value="${savedValue}"`);
  expect(saved).not.toContain('disabled=""');
});
