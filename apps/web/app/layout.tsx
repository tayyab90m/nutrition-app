import type { Metadata, Viewport } from "next";
import { Inter, Sora } from "next/font/google";
import { BottomNav, SideNav, TopBar } from "@/components/Nav";
import { AccountSync } from "@/components/AccountSync";
import { InstallPrompt } from "@/components/InstallPrompt";
import { HOME_DESCRIPTION, HOME_TITLE, previewDeployment, siteUrl } from "@/lib/seo";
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
  metadataBase: siteUrl,
  title: { default: `${HOME_TITLE} | NutriFree`, template: "%s | NutriFree" },
  description: HOME_DESCRIPTION,
  robots: previewDeployment ? { index: false, follow: true } : undefined,
  applicationName: "NutriFree",
  manifest: "/manifest.webmanifest",
  other: { "apple-mobile-web-app-capable": "yes" },
  appleWebApp: {
    capable: true,
    title: "NutriFree",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: { url: "/favicon.ico", sizes: "16x16 32x32 48x48 64x64", type: "image/vnd.microsoft.icon" },
    apple: "/apple-icon.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // One theme, so the browser chrome is one colour.
  themeColor: "#f8f4e9",
  colorScheme: "light",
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
            <main className="mx-auto w-full max-w-screen-sm px-4 pb-28 pt-5 sm:max-w-2xl sm:px-6 lg:max-w-5xl lg:px-9 lg:pb-14 lg:pt-10 xl:max-w-6xl">
              <TopBar />
              <AccountSync>{children}</AccountSync>
              <InstallPrompt />
            </main>
          </div>
        </div>
        <BottomNav />
      </body>
    </html>
  );
}
