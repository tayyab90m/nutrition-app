"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type AppLinkProps =
  | (Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string; documentNavigation?: false })
  | (ComponentProps<"a"> & { href: string; documentNavigation: true });

export function AppLink(props: AppLinkProps) {
  if (props.documentNavigation) {
    const { documentNavigation: _, ...anchor } = props;
    return <a {...anchor} />;
  }
  return <Link {...props} />;
}
