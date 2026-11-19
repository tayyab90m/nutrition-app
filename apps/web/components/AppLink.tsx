"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type AppLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  href: string;
};

export function AppLink({ href, prefetch, ...props }: AppLinkProps) {
  return (
    <Link
      {...props}
      href={href}
      prefetch={typeof window !== "undefined" && !navigator.onLine ? false : prefetch}
      onNavigate={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        // The service worker caches whole pages, so use a normal document
        // navigation when the Next.js route payload cannot be fetched.
        window.location.assign(href);
      }}
    />
  );
}
