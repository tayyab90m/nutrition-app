import type { Metadata, Viewport } from "next";
import { BottomNav } from "@/components/BottomNav";
import { InstallPrompt } from "@/components/InstallPrompt";
import "./globals.css";

export const metadata: Metadata = {
  title: "NutriFree — your free nutrition coach",
  description:
    "A free nutrition coach: your calories and macros worked out properly, and three meal plans priced for what you can actually spend.",
  applicationName: "NutriFree",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "NutriFree",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-icon.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#101310" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <div className="mx-auto flex min-h-dvh w-full max-w-screen-sm flex-col">
          <main className="flex-1 px-4 pb-28 pt-4">{children}</main>
        </div>
        <BottomNav />
        <InstallPrompt />
      </body>
    </html>
  );
}
