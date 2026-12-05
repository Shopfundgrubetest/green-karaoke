
"use strict";

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", event => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);

      if (response.type === "opaque" || response.status === 0) {
        return response;
      }

      const headers = new Headers(response.headers);

      headers.set(
        "Cross-Origin-Opener-Policy",
        "same-origin"
      );

      headers.set(
        "Cross-Origin-Embedder-Policy",
        "credentialless"
      );

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });

    } catch (error) {
      return new Response(
        "Netzwerkfehler: " + error.message,
        {
          status: 503,
          headers: {
            "Content-Type": "text/plain; charset=utf-8"
          }
        }
      );
    }
  })());
});
