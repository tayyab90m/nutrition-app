import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { BottomNav } from "@/components/BottomNav";
import { InstallPrompt } from "@/components/InstallPrompt";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-sora",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NutriFree — your free nutrition coach",
  description:
    "Your calories and macros worked out properly, and three meals a day chosen for your body and your goal.",
  applicationName: "NutriFree",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "NutriFree",
    statusBarStyle: "black-translucent",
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
  themeColor: "#0e1311",
  colorScheme: "dark",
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
    <html lang="en" className={`${inter.variable} ${sora.variable}`}>
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <div className="mx-auto flex min-h-dvh w-full max-w-screen-sm flex-col">
          <main className="flex-1 px-5 pb-28 pt-6">{children}</main>
        </div>
        <BottomNav />
        <InstallPrompt />
      </body>
    </html>
  );
}
