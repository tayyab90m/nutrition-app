import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  reloadOnOnline: false,
  exclude: [/.*/],
  disable: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The engine and data packages ship as TypeScript source.
  transpilePackages: ["@nutrifree/engine", "@nutrifree/data"],
  async rewrites() {
    const api = process.env.NUTRIFREE_API_ORIGIN ??
      (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "https://nutrifree-api.onrender.com");
    return [{ source: "/api/nutrifree/:path*", destination: `${api.replace(/\/$/, "")}/v1/:path*` }];
  },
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
