import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  // The coach must work offline after the first load (PLAN.md §13).
  disable: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The engine and data packages ship as TypeScript source.
  transpilePackages: ["@nutrifree/engine", "@nutrifree/data"],
  async headers() {
    return [
      {
        // A cached service worker is a stuck app: the browser would keep
        // serving the old one and never pick up a deploy. This lives here
        // rather than in a host's config so it holds wherever we deploy.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600" }],
      },
    ];
  },
};

export default withSerwist(nextConfig);
