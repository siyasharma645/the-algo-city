# Algorithm City

A frontend-only, session-local interactive city that evolves based on where you click.
No backend, no accounts, no tracking beyond in-memory React state.

## Run locally

```bash
npm install
npm run dev
```

## Build for production

```bash
npm run build
```

This outputs a static site to `dist/` — plain HTML/CSS/JS, deployable anywhere.

## Deploy

**Vercel / Netlify (easiest):**
1. Push this folder to a GitHub repo.
2. Import the repo in Vercel or Netlify.
3. Build command: `npm run build` — Output directory: `dist`.
   (Vercel auto-detects Vite; on Netlify set these two fields manually.)

**Any static host (GitHub Pages, S3, Cloudflare Pages, etc.):**
1. Run `npm run build`.
2. Upload the contents of `dist/` to your host.
   - For GitHub Pages specifically, set `base: '/your-repo-name/'` in `vite.config.js`
     before building, or use a custom domain to avoid path issues.

**Quick local preview of the production build:**
```bash
npm run build && npm run preview
```
