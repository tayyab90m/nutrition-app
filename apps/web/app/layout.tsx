import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { BottomNav, SideNav, TopBar } from "@/components/Nav";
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
  // The browser chrome follows the theme the reader is actually in.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eaf5e1" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1311" },
  ],
  colorScheme: "light dark",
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
        {/*
          One shell, three shapes: a phone column with a bottom bar, a roomier
          tablet column, and on a laptop a real website — sidebar beside a wide
          content area, no bottom bar at all.
        */}
        <div className="mx-auto flex w-full max-w-[90rem]">
          <SideNav />
          <div className="min-w-0 flex-1">
            <main className="mx-auto w-full max-w-screen-sm px-5 pb-28 pt-6 sm:max-w-2xl lg:max-w-5xl lg:px-10 lg:pb-14 lg:pt-10 xl:max-w-6xl">
              <TopBar />
              {children}
            </main>
          </div>
        </div>
        <BottomNav />
        <InstallPrompt />
      </body>
    </html>
  );
}
