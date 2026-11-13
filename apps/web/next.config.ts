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
};

export default withSerwist(nextConfig);
