"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

type AppLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  href: string;
};

export function AppLink(props: AppLinkProps) {
  return <Link {...props} />;
}
