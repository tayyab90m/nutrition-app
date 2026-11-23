import { AppLink } from "@/components/AppLink";
import type { ComponentProps, ReactNode } from "react";

export function Card({
  children,
  className = "",
  ...rest
}: ComponentProps<"section">) {
  return (
    <section
      className={`rounded-[1.375rem] border border-border bg-surface p-5 shadow-card ${className}`}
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
    <div className="mb-4">
      <h2 className="font-display text-lg font-semibold">{children}</h2>
      {hint ? (
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{hint}</p>
      ) : null}
    </div>
  );
}

/** Small all-caps label. Used above a number or a meal slot. */
export function Eyebrow({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-ink-faint ${className}`}
    >
      {children}
    </p>
  );
}

type ButtonStyle = {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  full?: boolean;
  compact?: boolean;
};

function buttonClass({
  variant = "primary",
  full = false,
  compact = false,
  className = "",
}: ButtonStyle & { className?: string }) {
  const styles = {
    primary: "bg-action text-action-ink font-bold hover:brightness-125",
    secondary: "border-2 border-control-border bg-surface text-brand hover:border-brand hover:bg-brand-soft",
    ghost: "text-ink-soft hover:bg-surface-2 hover:text-ink",
    danger: "border-2 border-danger bg-danger-soft text-danger hover:bg-surface",
  }[variant];

  const size = compact ? "min-h-11 rounded-xl px-3 text-sm" : "min-h-12 rounded-2xl px-5 text-[0.9375rem]";
  return `inline-flex items-center justify-center gap-2 text-center font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand transition-[background-color,border-color,color,filter,transform] motion-safe:enabled:active:scale-[0.98] disabled:cursor-not-allowed ${size} ${styles} ${full ? "w-full" : ""} ${className}`;
}

export function Button({ variant, full, compact, className, ...rest }: ComponentProps<"button"> & ButtonStyle) {
  return <button type="button" className={buttonClass({ variant, full, compact, className })} {...rest} />;
}

export function ButtonLink({ variant, full, compact, className, ...rest }: ComponentProps<typeof AppLink> & ButtonStyle) {
  return <AppLink className={buttonClass({ variant, full, compact, className })} {...rest} />;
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
      className={`min-h-12 rounded-full border-2 px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
        selected
          ? "border-action bg-action text-action-ink font-semibold"
          : "border-control-border bg-surface text-ink hover:border-brand hover:bg-brand-soft"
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
    brand: "bg-brand-soft text-brand border border-brand-border",
    accent: "bg-accent-soft text-accent border border-accent-border",
    danger: "bg-danger-soft text-danger border border-danger-border",
  }[tone];
  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-semibold leading-snug ${styles}`}
    >
      {children}
    </span>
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
      <p className="font-display text-base font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-soft">
        {body}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}

export function SwapIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 8h13l-3.5-3.5" />
      <path d="M21 16H8l3.5 3.5" />
    </svg>
  );
}
