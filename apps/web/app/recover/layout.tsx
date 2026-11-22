import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Recover your meal plan",
  robots: { index: false, follow: true },
};

export default function RecoverLayout({ children }: { children: ReactNode }) {
  return children;
}
