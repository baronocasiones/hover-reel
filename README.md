# Hover Reel

A browser-local film index: paste direct video links, narrow the wall with one filter facet at a time, and hover a plate to preview it muted at 2×. Nothing leaves the browser; clips, favorites, and added links live in `localStorage`.

## Run locally

Requires Node 22.12 or newer.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 17 Node tests for links, filters, and storage
npm run build    # production bundle in dist/
npm run preview  # serve dist/ at http://localhost:4173
```

## What it does

- **Direct links only.** Paste one or more URLs separated by whitespace. Each must be `https` and its pathname must end in `.mp4` or `.webm`; query strings and #fragments are handled. HTTP, extensionless, page, credentialed, and malformed links are rejected with a reason.
- **Batch add.** Valid links are deduplicated by normalized URL, titles come from filenames, and one optional batch tag applies to all accepted links (blank becomes `untagged`). Results break down Accepted / Skipped / Rejected per line; rejected text stays in the field for editing. A successful add resets the active filter to All.
- **One facet at a time.** Filter by Tag, Length (`Under 15s`, `15–60s`, `Over 60s`), Text (case- and diacritic-insensitive over title and tag), Favorites, or Library (`Demo` / `Mine`). `All` clears everything; switching facets clears the previous value.
- **Hover preview.** Previews are muted, looping, inline, and forced to `2×`. Only one video plays at a time. Leaving the plate pauses and resets it; previews stop on filter or list changes, view changes, removal, drag, window blur, and tab hide.
- **Touch and keyboard.** On touch, tapping the media toggles the preview. Keyboard focus alone never autoplays; the explicit Play/Pause button does. With `prefers-reduced-motion: reduce`, hover autoplay and the Spiral view are disabled, but explicit Play still works.
- **Source errors.** A valid link whose host refuses or cannot decode the file shows a visible card error state and skips hover autoplay. Explicit Play retries the request.
- **Duplicate views.** Grid is the default and accessible fallback. On fine-pointer screens at least 960px wide, Spiral shows a seven-plate rotating helix with continuous drag, snapping, arrow keys, Prev/Next, side-plate selection, horizontal or Shift-wheel input, live-region titles, and front-plate hover preview. It wraps at the ends, resets on filter changes, never auto-rotates, persists no phase, and hides itself when its input or motion requirements are not met.
- **Collection.** Demo clips are permanent. Added links can be removed immediately with no undo. There is no title/tag editing, audio, lightbox, or fullscreen mode.

The six bundled demo clips are silent 640×360 H.264 MP4s with WebP posters cut from real frames. User links without a poster show a paper title tile until the first frame paints.

## Design and constraints

The visual system is a light Swiss film index: paper `#F2F0EA`, ink `#12120F`, one signal red `#C92519`, Archivo Variable only, tabular numerals, a 12-column asymmetric grid, zero corner radius, hairline rules, no shadows, no gradients, no glass, and red reserved for state. Body text contrast is at least 4.5:1 and indicators are at least 3:1. The grid collapses to two columns at 1040px and one column at 720px.

Budgets at build time:

| Asset | Measured | Budget |
| --- | --- | --- |
| Initial JS + CSS (gzip, excluding fonts) | 93.87 kB (87.44 kB JS + 6.43 kB CSS) | ≤ 200 kB |
| Font files | 80.76 kB total across Latin, Latin-ext, Vietnamese (Latin only loads by default) | ≤ 100 kB |
| Seeds + posters | 4.5 MB | ≤ 12 MB |

The app is frontend-only: Vite + React, no backend, accounts, database, router, or state library. `localStorage` key: `hover-reel.v1.clips`. Filter, open facet, view, and Spiral phase are session-only.

## Deploy

- **Public repository:** <https://github.com/baronocasiones/hover-reel>
- **Live site (GitHub Pages):** <https://baronocasiones.github.io/hover-reel/>

The GitHub Pages build uses the project subpath: `npx vite build --base=/hover-reel/` and publishes the output to the `gh-pages` branch. Seed asset paths follow `import.meta.env.BASE_URL`, and `public/.nojekyll` is included.

`render.yaml` also describes a Render static site using `npm ci && npm run build`, publishing `dist/`, with Node `22.12.0`. The Render Blueprint is ready but has not been deployed.

## Demo sources

“Sintel” and “Big Buck Bunny” © Blender Foundation, CC BY 3.0, via [durian.blender.org](https://durian.blender.org/) and [peach.blender.org](https://peach.blender.org/). Jellyfish footage via [test-videos.co.uk](https://test-videos.co.uk/jellyfish/mp4-h264). Clips were shortened, silenced, and re-encoded for this index.
