"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Coach", icon: ChatIcon },
  { href: "/meals", label: "Meals", icon: PlateIcon },
  { href: "/progress", label: "Progress", icon: ChartIcon },
  { href: "/learn", label: "Guides", icon: BookIcon },
  { href: "/me", label: "Me", icon: PersonIcon },
] as const;

/*
 * Phone and tablet keep the thumb-reachable bar; desktop gets the sidebar.
 * Both carry the same five destinations — dropping Guides from the bar left it
 * unreachable on a phone, which is where most people read.
 */
const BOTTOM_ITEMS = ITEMS;

function useIsActive() {
  const pathname = usePathname();
  return (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function BottomNav() {
  const isActive = useIsActive();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 backdrop-blur lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex w-full max-w-screen-sm">
        {BOTTOM_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1.5 text-[0.6875rem] transition-colors ${
                  active
                    ? "font-semibold text-brand"
                    : "font-medium text-ink-faint hover:text-ink-soft"
                }`}
              >
                <Icon active={active} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Desktop navigation: a real sidebar, so the app reads as a website. */
export function SideNav() {
  const isActive = useIsActive();

  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border px-4 py-7 lg:flex">
      <Link href="/" className="mb-8 flex items-center gap-2.5 px-2">
        <Logo />
        <span className="font-display text-lg font-semibold tracking-tight">
          NutriFree
        </span>
      </Link>

      <nav aria-label="Main">
        <ul className="space-y-1">
          {ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] transition-colors ${
                    active
                      ? "bg-brand-soft font-semibold text-brand"
                      : "font-medium text-ink-soft hover:bg-surface hover:text-ink"
                  }`}
                >
                  <Icon active={active} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <p className="mt-auto px-3 text-xs leading-relaxed text-ink-faint">
        Free, with no ads and no tracking. Not medical advice.
      </p>
    </aside>
  );
}

/** Shown above the content on phones and tablets, where there is no sidebar. */
export function TopBar() {
  return (
    <header className="mb-5 flex items-center gap-2.5 lg:hidden">
      <Logo />
      <span className="font-display text-base font-semibold tracking-tight">
        NutriFree
      </span>
    </header>
  );
}

function Logo() {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-ink"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 21c0-6 2-10 7-13-1 7-3 10-7 13Z" />
        <path d="M12 21c0-5-1.5-8-5-10.5 1 5.5 2.5 8 5 10.5Z" />
      </svg>
    </span>
  );
}

interface IconProps {
  active?: boolean;
}

function base(active?: boolean) {
  return {
    width: 21,
    height: 21,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: active ? 2.1 : 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
}

function ChatIcon({ active }: IconProps) {
  return (
    <svg {...base(active)}>
      <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-3.4-.6L3 21l1.3-4.2A8.2 8.2 0 0 1 3 11.5a8.4 8.4 0 0 1 9-8.4 8.4 8.4 0 0 1 9 8.4Z" />
    </svg>
  );
}

function PlateIcon({ active }: IconProps) {
  return (
    <svg {...base(active)}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
    </svg>
  );
}

function ChartIcon({ active }: IconProps) {
  return (
    <svg {...base(active)}>
      <path d="M3 17l5.5-6 4 3.5L21 6" />
      <path d="M15 6h6v6" />
    </svg>
  );
}

function BookIcon({ active }: IconProps) {
  return (
    <svg {...base(active)}>
      <path d="M4 19.5V5a2 2 0 0 1 2-2h13v18H6.5A2.5 2.5 0 0 0 4 19.5Z" />
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H19" />
    </svg>
  );
}

function PersonIcon({ active }: IconProps) {
  return (
    <svg {...base(active)}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}
