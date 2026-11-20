import { defaultCache } from "@serwist/next/worker";
import { GUIDES } from "@nutrifree/engine";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
    __NUTRIFREE_BUILD_ID: string;
  }
}

declare const self: ServiceWorkerGlobalScope;

const offlinePages = [
  "/", "/meals", "/me", "/progress", "/scan", "/offline", "/learn",
  ...Object.keys(GUIDES).map((goal) => `/learn/${goal}`),
];

const serwist = new Serwist({
  precacheEntries: [
    ...(self.__SW_MANIFEST ?? []),
    ...offlinePages.map((url) => ({ url, revision: self.__NUTRIFREE_BUILD_ID })),
  ],
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    { matcher: ({ url }) => url.pathname.startsWith("/api/nutrifree/"), handler: new NetworkOnly() },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
