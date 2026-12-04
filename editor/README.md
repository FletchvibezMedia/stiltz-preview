# Stiltz content dashboard

Heather (`heather@stiltzfl.com`) and Eric (`eric.fletch@gmail.com`) can prepare
text and replacement-photo drafts for About us, Meet the team, Testimonials,
and Florida installations. The catalog is a snapshot of current public copy.
The dashboard clearly labels every edit as a draft; sending for review only
changes its status. It does not publish or send notification emails.

The Worker has only a private R2 bucket binding. It cannot deploy, edit code,
change the public website, delete content, access leads, manage users, alter
layouts/URLs/SEO, or modify infrastructure. There is no publish API. Eric can
download the saved JSON and approved photos, then apply reviewed changes using
the existing website deployment process. Catalog additions require code review.

## Deployment

Run `node editor/build.mjs` and `node --test editor/handler.test.mjs`.
Deploy the generated Worker with a dedicated `stiltz-editor-drafts` R2 bucket
bound as `CONTENT`. Keep the bucket private. Protect **all traffic** to this
Worker with Cloudflare Access; grant only the two exact email addresses above,
using email one-time-code login or an approved existing identity provider.
The Worker also independently checks `ctx.access.getIdentity()` and rejects
missing identities, forged email headers, and all other users. It fails closed
before Access is configured and has no static-asset router.

Keep this independent from `stiltz-form-handler` and the public site. No public
site route or domain change is required. R2 is the only runtime data store;
drafts and uploads never go into Git. Uploaded raster files are size limited,
type checked and privately served. Updates use conditional writes to prevent
lost edits, with previous revisions archived. No permanent delete endpoint exists.
