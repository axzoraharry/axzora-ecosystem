# Axzora Ecosystem

A single-page dashboard for everything under the [Axzora](https://github.com/axzoraharry)
account: AxzoraOS, the OTA hub, Axzora Ludo, the Happy Paisa super app, the docs site
and Satyug OS.

It is a Vite + React + TypeScript + Tailwind + shadcn/ui app, and it does one thing
beyond static links: **it probes the live endpoints** (`/update/check` on the hub and
`/health` on the Ludo server) and shows real latency, the current OTA version and
whether a service is deployed at all. No mocks — an unreachable service reads as
`not deployed` or `unreachable`, and non-JSON or unhealthy HTTP 200 payloads read as
`offline`.

## Develop

```bash
cd frontend
npm ci
npm run dev                              # http://localhost:3000
npm run lint                             # ESLint
npx tsc -p tsconfig.app.json --noEmit    # strict TypeScript check
npm test                                 # Node --test unit tests
npm run build                            # dist/ (base: /axzora-ecosystem/ by default)
npm run preview                          # serve dist/ at /axzora-ecosystem/
```

## What is on the page

| Section | Source |
|---|---|
| Hero, live endpoints | `src/pages/Index.tsx`, `src/hooks/useProbe.ts`, `src/lib/probe.ts` |
| Project cards and numbers | `src/data/ecosystem.ts` |
| Theme tokens | `src/index.css` + `tailwind.config.ts` (dark by default) |

Edit `src/data/ecosystem.ts` when a service moves — nothing else needs touching.

### Adding a probed endpoint

Append to the `endpoints` array in `src/data/ecosystem.ts`:

```ts
{
  id: "ludo",
  label: "Ludo health",
  url: "https://axzora-ludo.onrender.com/health",
  pick: (data) =>
    data && typeof data === "object" && (data as Record<string, unknown>).ok === true
      ? "ok"
      : null,
}
```

`LiveStrip` maps dynamically over `endpoints`, so new entries appear automatically and
respond to the `recheck` button.

The endpoint must send `Access-Control-Allow-Origin` for a browser to read it.
The Axzora hub does (`*`); a Render 404 page does not, which is why an
undeployed service shows as `unreachable` rather than a status code.

## Cleanup applied in this pass

- **Removed a third-party script injected by the site generator:**
  `<script src="https://cdn.jsdelivr.net/gh/hvardhan878/scripts@d02e774/von.js">`
  plus the `window.__WS_TOKEN__` global. It was loading code from an unrelated
  GitHub account into every page load. Never re-add it.
- Replaced the placeholder page ("Welcome to Your Blank App") with the real
  dashboard; the document title, description and Open Graph tags are now Axzora's
  instead of `blank-canvas-template` by "Von".
- Deleted `frontend/bun.lockb`: two competing lockfiles drift apart silently, and
  the app is installed with npm (`package-lock.json` is the only lockfile now).

## Deploy

Production builds default to `base: "/axzora-ecosystem/"` for GitHub Pages subpath
hosting. Override with `VITE_BASE_PATH=/` when deploying to a root domain:

```bash
cd frontend && npm ci && npm run build
# or for a root domain:
cd frontend && npm ci && VITE_BASE_PATH=/ npm run build
```

Because the app uses `BrowserRouter` with `basename={import.meta.env.BASE_URL}`, a
static host that does not rewrite unknown paths to `index.html` needs a `404.html`
copy of `index.html` (or a server rewrite rule).
