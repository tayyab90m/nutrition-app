"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  countryOf,
  hasOwnCuisine,
  searchCountries,
  poolRegionFor,
} from "@nutrifree/data";
import type { AnswerValue, StepInput } from "@/lib/onboarding";
import { Button, Chip } from "./ui";

/**
 * The input for one onboarding question. Keyboard is always available and
 * every control is at least 44px tall.
 */
export function StepControl({
  input,
  initial,
  submitLabel = "Next",
  onSubmit,
}: {
  input: StepInput;
  initial?: AnswerValue;
  submitLabel?: string;
  onSubmit: (value: AnswerValue) => void;
}) {
  switch (input.kind) {
    case "text":
      return (
        <TextControl
          input={input}
          initial={typeof initial === "string" ? initial : ""}
          submitLabel={submitLabel}
          onSubmit={onSubmit}
        />
      );
    case "chips":
      return (
        <div className="flex flex-wrap gap-2">
          {input.options.map((option) => (
            <div key={option.value} className="flex flex-col">
              <Chip
                selected={initial === option.value}
                onClick={() => onSubmit(option.value)}
              >
                {option.label}
              </Chip>
              {option.hint ? (
                <span className="mt-1 max-w-44 px-1 text-xs text-ink-faint">
                  {option.hint}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      );
    case "cards":
      return (
        <div className="grid gap-2">
          {input.options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onSubmit(option.value)}
              className={`rounded-2xl border p-4 text-left transition ${
                initial === option.value
                  ? "border-brand bg-brand-soft"
                  : "border-border bg-surface hover:border-ink-faint"
              }`}
            >
              <span className="block font-semibold">{option.label}</span>
              {option.hint ? (
                <span className="mt-0.5 block text-sm text-ink-soft">
                  {option.hint}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      );
    case "multi":
      return (
        <MultiControl
          input={input}
          initial={Array.isArray(initial) ? initial : []}
          onSubmit={onSubmit}
        />
      );
    case "country":
      return (
        <CountryControl
          input={input}
          initial={typeof initial === "string" ? initial : ""}
          onSubmit={onSubmit}
        />
      );
    case "measurement":
      return (
        <MeasurementControl
          input={input}
          initial={typeof initial === "number" ? initial : undefined}
          submitLabel={submitLabel}
          onSubmit={onSubmit}
        />
      );
    case "slider":
      return (
        <SliderControl
          input={input}
          initial={typeof initial === "number" ? initial : input.initial}
          submitLabel={submitLabel}
          onSubmit={onSubmit}
        />
      );
  }
}

/**
 * Type a couple of letters, pick a country. There are nearly two hundred, so
 * a list of chips is not an option and a native <select> is miserable on a
 * phone. Suggestions start at two characters, which is also exactly an ISO
 * code.
 */
function CountryControl({
  input,
  initial,
  onSubmit,
}: {
  input: Extract<StepInput, { kind: "country" }>;
  initial: string;
  onSubmit: (value: AnswerValue) => void;
}) {
  const [query, setQuery] = useState(() =>
    initial ? countryOf(initial).name : "",
  );
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState(-1);
  const matches = useMemo(() => searchCountries(query), [query]);
  const id = useId();
  const listId = `${id}-suggestions`;
  const expanded = open && matches.length > 0;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="sr-only">
        Country
      </label>
      <input
        id={id}
        type="text"
        autoComplete="country-name"
        autoCapitalize="words"
        spellCheck={false}
        value={query}
        placeholder={input.placeholder}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            setOpen(false);
            setActive(-1);
          }
          if (!matches.length) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => event.key === "ArrowDown"
              ? (index + 1) % matches.length
              : (index > 0 ? index - 1 : matches.length - 1));
          }
          if (event.key === "Enter" && expanded) {
            const country = matches[active] ?? (matches.length === 1 ? matches[0] : undefined);
            if (country) {
              event.preventDefault();
              onSubmit(country.code);
            }
          }
        }}
        role="combobox"
        aria-expanded={expanded}
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        aria-controls={listId}
        aria-autocomplete="list"
        className="min-h-12 w-full rounded-2xl border border-border bg-surface px-4 text-base text-ink outline-none transition focus:border-brand"
      />

      {query.trim().length >= 2 && matches.length === 0 ? (
        <p className="px-1 text-sm text-ink-soft">
          No country by that name. Try another spelling.
        </p>
      ) : null}

      <ul id={listId} role="listbox" hidden={!expanded} className="space-y-1.5">
        {matches.map((country, index) => (
          <li key={country.code} role="presentation">
            <button
              id={`${listId}-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={active === index}
              onClick={() => onSubmit(country.code)}
              className={`flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border px-4 py-2 text-left text-sm font-medium transition hover:border-border-strong ${
                active === index ? "border-brand bg-brand-soft" : "border-border bg-surface-2"
              }`}
            >
              <span>{country.name}</span>
              {/* Said up front, so nobody picks a country expecting dishes we
                  have not written. */}
              {hasOwnCuisine(country.code) ? null : (
                <span className="shrink-0 text-xs font-normal text-ink-faint">
                  Menu from {countryOf(poolRegionFor(country.code)).name}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TextControl({
  input,
  initial,
  submitLabel,
  onSubmit,
}: {
  input: Extract<StepInput, { kind: "text" }>;
  initial: string;
  submitLabel: string;
  onSubmit: (value: AnswerValue) => void;
}) {
  const [value, setValue] = useState(initial);

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value.trim() ? value.trim() : null);
      }}
    >
      <input
        value={value}
        maxLength={input.maxLength}
        placeholder={input.placeholder}
        onChange={(event) => setValue(event.target.value)}
        className="min-h-12 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 text-base outline-none placeholder:text-ink-faint focus:border-brand"
        aria-label={input.placeholder}
      />
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}

function MeasurementControl({
  input,
  initial,
  submitLabel,
  onSubmit,
}: {
  input: Extract<StepInput, { kind: "measurement" }>;
  initial?: number;
  submitLabel: string;
  onSubmit: (value: number) => void;
}) {
  const [value, setValue] = useState(initial === undefined ? "" : String(initial));
  const numeric = Number(value);
  const valid = value !== "" && Number.isFinite(numeric) && numeric >= input.min && numeric <= input.max &&
    (!input.whole || Number.isInteger(numeric));

  return (
    <form className="space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (valid) onSubmit(numeric);
    }}>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-medium">
          {input.label}
          <input
            className="mt-1 block min-h-12 w-full rounded-xl border border-border bg-surface px-3 text-base focus:border-brand"
            type="number"
            inputMode={input.whole ? "numeric" : "decimal"}
            min={input.min}
            max={input.max}
            step={input.whole ? 1 : "any"}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            required
          />
        </label>
        <Button type="submit" disabled={!valid} className="disabled:opacity-50">{submitLabel}</Button>
      </div>
      {valid && input.secondary ? <p className="text-sm text-ink-soft">{input.secondary(numeric)}</p> : null}
    </form>
  );
}

function MultiControl({
  input,
  initial,
  onSubmit,
}: {
  input: Extract<StepInput, { kind: "multi" }>;
  initial: string[];
  onSubmit: (value: AnswerValue) => void;
}) {
  const [picked, setPicked] = useState<string[]>(initial);

  const toggle = (value: string) =>
    setPicked((current) =>
      current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value],
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {input.options.map((option) => (
          <Chip
            key={option.value}
            selected={picked.includes(option.value)}
            onClick={() => toggle(option.value)}
          >
            {option.label}
          </Chip>
        ))}
      </div>
      <div className="flex gap-2">
        <Button onClick={() => onSubmit(picked)} full>
          {picked.length > 0 ? `Continue with ${picked.length}` : "Continue"}
        </Button>
        <Button variant="secondary" onClick={() => onSubmit([])}>
          {input.noneLabel}
        </Button>
      </div>
    </div>
  );
}

function SliderControl({
  input,
  initial,
  submitLabel,
  onSubmit,
}: {
  input: Extract<StepInput, { kind: "slider" }>;
  initial: number;
  submitLabel: string;
  onSubmit: (value: AnswerValue) => void;
}) {
  const [value, setValue] = useState(initial);

  // A new question of the same kind must reset to its own default.
  useEffect(() => setValue(initial), [initial]);

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <output className="text-3xl font-semibold tabular-nums" htmlFor="step-slider">
          {value}
          <span className="ml-1 text-base font-medium text-ink-soft">
            {input.suffix}
          </span>
          {input.secondary ? (
            <span className="ml-2 text-base font-medium text-ink-faint tabular-nums">
              {input.secondary(value)}
            </span>
          ) : null}
        </output>
        <div className="flex gap-1">
          <StepButton
            label={`Down one ${input.suffix}`}
            onClick={() => setValue((v) => Math.max(input.min, v - input.step))}
          >
            −
          </StepButton>
          <StepButton
            label={`Up one ${input.suffix}`}
            onClick={() => setValue((v) => Math.min(input.max, v + input.step))}
          >
            +
          </StepButton>
        </div>
      </div>
      <input
        id="step-slider"
        type="range"
        min={input.min}
        max={input.max}
        step={input.step}
        value={value}
        onChange={(event) => setValue(Number(event.target.value))}
        aria-valuetext={
          input.secondary
            ? `${value} ${input.suffix}, ${input.secondary(value)}`
            : `${value} ${input.suffix}`
        }
      />
      <div className="flex justify-between text-xs text-ink-faint">
        <span>
          {input.min} {input.suffix}
        </span>
        <span>
          {input.max} {input.suffix}
        </span>
      </div>
      <Button onClick={() => onSubmit(value)} full>
        {submitLabel}
      </Button>
    </div>
  );
}

function StepButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="size-11 rounded-full border border-border bg-surface text-lg font-semibold text-ink-soft hover:border-ink-faint"
    >
      {children}
    </button>
  );
}
