import type { ComponentProps, ReactNode } from "react";

export function Card({
  children,
  className = "",
  ...rest
}: ComponentProps<"section">) {
  return (
    <section
      className={`rounded-2xl border border-border bg-surface p-4 ${className}`}
      {...rest}
    >
      {children}
    </section>
  );
}

export function SectionTitle({
  children,
  hint,
}: {
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="mb-3">
      <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
      {hint ? <p className="mt-0.5 text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost";
  full?: boolean;
};

export function Button({
  variant = "primary",
  full = false,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const styles = {
    primary: "bg-brand text-brand-ink hover:opacity-90",
    secondary:
      "bg-surface-2 text-ink border border-border hover:border-ink-faint",
    ghost: "text-ink-soft hover:text-ink",
  }[variant];

  return (
    <button
      className={`min-h-11 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${styles} ${
        full ? "w-full" : ""
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Chip({
  selected = false,
  className = "",
  children,
  ...rest
}: ComponentProps<"button"> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition ${
        selected
          ? "border-brand bg-brand text-brand-ink"
          : "border-border bg-surface text-ink hover:border-ink-faint"
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "brand" | "accent" | "danger";
}) {
  const styles = {
    neutral: "bg-surface-2 text-ink-soft",
    brand: "bg-brand-soft text-brand",
    accent: "bg-accent-soft text-accent",
    danger: "bg-danger-soft text-danger",
  }[tone];
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>
      {children}
    </span>
  );
}

/** A number with a tap-to-explain line underneath. */
export function Stat({
  label,
  value,
  unit,
  explanation,
}: {
  label: string;
  value: string | number;
  unit?: string;
  explanation?: string;
}) {
  return (
    <details className="group rounded-xl bg-surface-2 p-3">
      <summary className="cursor-pointer list-none">
        <span className="block text-xs font-medium uppercase tracking-wide text-ink-faint">
          {label}
        </span>
        <span className="mt-0.5 block text-xl font-semibold tabular-nums">
          {value}
          {unit ? (
            <span className="ml-1 text-sm font-medium text-ink-soft">{unit}</span>
          ) : null}
        </span>
        {explanation ? (
          <span className="mt-1 block text-xs text-ink-faint group-open:hidden">
            Why this number?
          </span>
        ) : null}
      </summary>
      {explanation ? (
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{explanation}</p>
      ) : null}
    </details>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <Card className="text-center">
      <p className="font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-sm text-ink-soft">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}
