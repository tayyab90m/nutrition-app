import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const retiredCaches = new Set([
  "google-fonts-webfonts", "google-fonts-stylesheets", "static-font-assets",
  "static-image-assets", "next-static-js-assets", "next-image", "static-audio-assets",
  "static-video-assets", "static-js-assets", "static-style-assets", "next-data",
  "static-data-assets", "apis", "pages-rsc-prefetch", "pages-rsc", "pages",
  "others", "cross-origin",
]);

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) =>
      retiredCaches.has(name) || name.startsWith("serwist-precache-v2-")
    ).map((name) => caches.delete(name)));
  })());
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [{ matcher: () => true, handler: new NetworkOnly() }],
});

serwist.addEventListeners();
