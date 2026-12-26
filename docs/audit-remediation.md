# Production quality checks

The production export preserves existing URLs, CMS field IDs, layouts and model/photo assignments. Existing browser-side image replacements are applied before HTML is served, so the initial page uses the same verified photo.

`prepare-production.mjs` runs `remediate-site.mjs`. Both Cloudflare and GitHub use that export. Desktop panel CSS is copied from the committed approved asset; CI must not regenerate it after export.

The image pipeline decodes each original completely, generates responsive WebP copies at quality 86 with EXIF orientation applied, and records source checksums in `image-provenance.json`. Good originals remain available for existing media URLs and the editor. Known corrupt, unused captures are omitted. Future corrupt captures fail the build rather than silently publishing. Carousel source, responsive candidates and full-size zoom source must change together.

The shared static gate checks unique titles and descriptions, one H1 per existing page, social images, local image/link targets and fragment IDs. GitHub additionally checks model layouts, page panels and contrast, form delivery with mocks, testimonial letters, social video, tracking, responsive photo identity and keyboard zoom. Test a branch successfully before advancing main: Cloudflare automatic deployments run the shared static gate, but do not wait for GitHub's separate browser suite.

The empty blog stays out of the static sitemap and uses noindex,follow. Published CMS articles enable the listing, add article URLs to the sitemap and generate article metadata. Photo overrides discard the old responsive and zoom sources.

Production form success sends one explicit GA4 generate_lead event only after an accepted API response, without customer fields. Unit tests cover rejection and preview-host suppression; automated form tests mock email and Turnstile instead of sending client mail. Analytics reporting, Search Console coverage and actual inbox delivery require their respective account checks and cannot be inferred from a successful build.
