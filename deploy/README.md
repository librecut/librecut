# LibreCut deploy

The editor is a static export served by a Cloudflare Worker at
`https://civilkit.io/librecut/`.

```
export CLOUDFLARE_API_TOKEN=...   # needs Workers + route edit on the civilkit.io zone
./deploy/deploy.sh                # build, stage, deploy
./deploy/deploy.sh --dry-run      # build and stage only
```

- `apps/web` builds with `LIBRECUT_STATIC=1` (`bun run build:static`): `output: "export"`,
  `basePath: "/librecut"`. API routes, sitemap/robots/rss and the empty content pages are
  moved aside during the build and restored afterwards.
- `worker.js` redirects bare `/librecut`, rewrites `/librecut/editor/<id>/` to the single
  pre-rendered `/librecut/editor/_/` shell (the page reads the real id from the URL), and
  serves everything else from static assets.
- Routes: `civilkit.io/librecut` and `civilkit.io/librecut/*`, which win over the root
  `civilkit.io/*` route.
- Run wrangler from the staged temp dir (the script does); `npx wrangler` fails inside the
  monorepo.
- After a deploy, a tab can briefly load the previous HTML. Reload before judging a change.
- Rollback: `npx wrangler@4 rollback` from the stage dir, or delete the two routes.

Not available in the static build: anything backed by the removed API routes (sound search,
feedback). Cross-origin isolation is off, so threaded WASM falls back to single-threaded.
