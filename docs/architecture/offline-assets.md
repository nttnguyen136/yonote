# Offline application assets

YONOTE prepares the application shell during the first successful service worker installation. The shell includes the HTML entry point, PWA icons, local PlantUML assets, and the client output from Vite. This lets the first use of a lazy renderer succeed offline after the shell is ready.

## Build and cache lifecycle

The Vite client build emits `offline-assets.js`. Its URL list includes the generated JavaScript chunks, CSS, and font files under `assets/`, plus the fixed shell files. Vite emits fonts as same-origin files so they comply with the existing Content Security Policy. The revision fingerprints the hashed output paths and the contents of fixed files. The service worker imports that list and uses a revisioned `yonote-shell-*` cache. Installation waits for every listed resource. A failed install leaves the active worker in service. A successful activation removes older YONOTE shell caches and claims existing clients.

Lazy chunks still execute only when their features are opened. Precache adds a one-time transfer and a device storage cost even for features a user has yet to open. Run `npm run build` so PlantUML assets are copied before Vite generates the manifest.

## Privacy and local verification

The cache is populated only from the generated shell list. Lookup uses the asset URL because preload and module requests can send different `Origin` headers for the same static file. API paths, other origins, and non-GET requests bypass the service worker. Navigations use the network when available and fall back to the cached shell on network failure. Private Offline Mode keeps notes in browser storage. Shared notes still require their Cloud Mode API response.

To verify a build, start the production preview and open the launch screen with a clean browser profile. Wait until the service worker controls the page, then disable networking and reload before opening Private Offline Mode. Open a note containing math, a highlighted code block, Mermaid, and PlantUML. Check the rendered output, the KaTeX font request, and the absence of API and third-party requests while the workspace is open. Inspect Cache Storage for the revisioned shell and confirm API responses are absent.
