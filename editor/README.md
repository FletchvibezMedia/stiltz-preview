# Stiltz of Florida content editor

Heather (heather@stiltzfl.com) and Eric (eric.fletch@gmail.com) are the only allowed editors. Cloudflare Access must protect **all traffic to the stiltz-content-editor Worker**, including workers.dev, every custom domain and every preview. Use the exact-email policy and email one-time PIN login. The handler independently requires native `ctx.access.getIdentity()` and rejects missing identity, forged email headers and all other emails. Do not expose this editor using a hostname-only preview policy.

## Capabilities

- Edit approved text and replace photos on 18 existing pages; upload JPG/PNG/WebP and set alt text.
- Manage full testimonials and homepage excerpts, choose featured reviews, archive or restore.
- Create, edit, publish and archive original blog posts under /blog/. Published URL names are locked to avoid accidental broken links. The official syndicated Stiltz News feed stays separate.
- Save drafts, preview saved changes, explicitly publish, and restore archived revisions to a draft.
- No raw HTML, scripts, layout tools, navigation changes, forms, analytics, DNS, deployment, user management or infrastructure controls. No leads are stored here.

## Storage and publishing

The existing private R2 bucket `stiltz-editor-drafts` is bound as `CONTENT` to the editor. The public **stiltz-preview Pages project** also needs a production R2 binding named `CONTENT` to the same bucket. Its advanced-mode `_worker.js` reads only `cms/published.json` and referenced published media. No draft JSON, history or unused uploads have public endpoints. R2 public access stays disabled.

Drafts and published documents use separate R2 keys and conditional ETag writes. Stale saves and publishes return 409. Before replacement, prior states are archived under `history/`; restoration only creates a draft. There is no permanent-delete API. Uploaded files receive random immutable names. Public HTML has no-store caching after a content release so new publication is visible immediately.

The public Pages Worker rewrites only marked, allowlisted text/photo slots and fixed testimonial/blog templates using HTMLRewriter. Text is escaped. Layout and script assets pass through to Pages' `ASSETS` binding. The existing consultation Worker route keeps ownership of /api/consultation. If content storage is missing, corrupt or unavailable, Pages serves the approved static site. No GitHub deployment credential or API token is stored in the editor.

## Build and verify

From the repository root:

```
node editor/build.mjs
node --check editor/worker.mjs
NODE_PATH=/tmp/stiltz-layout/node_modules node --test cms/cms.test.mjs
NODE_PATH=/tmp/stiltz-layout/node_modules node scripts/verify-content-editor.cjs
```

Tests use local Miniflare/R2 and synthetic identities in test-only harnesses; production bundles never include these identity shims. UI test reviews and articles are local-only and never reach Heather's live site.

The normal production export writes `_worker.js`, `_routes.json`, a marked static site and /blog/. The GitHub Pages preview remains a static fallback; Cloudflare Pages provides live editing. Do not upload the private editor bundle into the public site's build directory.

`cms/catalog.json` contains the approved field list. `scripts/seed-content-editor.mjs` is a one-time import tool for the current approved public site; do not rerun it over client edits. If a developer changes the underlying copy or photo slots, update the catalog deliberately, preserving existing IDs or migrating field values. Rebuild the editor after changing its source or catalog.

## Deployment order

1. Keep R2 private. Confirm CONTENT is attached to the private editor and the public Pages project.
2. Build, test and save the new editor Worker version. The handler fails closed if Access is not attached.
3. Deploy the public Pages reader through the existing Git integration. With no published document, it serves the approved static pages.
4. At the access-grant step, apply the exact Heather + Eric policy to **All traffic** on the editor Worker. Confirm the sign-in screen offers email one-time PIN.
5. Verify unauthorized visitors receive the Access login and cannot read any editor API or media; verify the owner's signed-in dashboard. Heather uses her own emailed code; never create or share a common password.
6. Use staging/local data to verify draft, publish, archive and restore. Do not publish synthetic test reviews on the live site.
