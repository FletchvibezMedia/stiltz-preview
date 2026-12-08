# Stiltz consultation delivery

The public forms POST to `/api/consultation` on stiltzofflorida.com. The Worker
always sends to `heather@stiltzfl.com`; the submitted email becomes Reply-To.
It does not use NetSuite, corporate lead routing, or the visitor's email app.

Before enabling the production frontend:

1. In the existing Cloudflare account, inspect the current Worker and Email
   Service configuration. Preserve existing domain mail records and services.
2. Onboard `forms.stiltzofflorida.com` as an Email Sending domain if necessary. Verify
   `heather@stiltzfl.com` as a destination if the account's plan requires it.
   This does not require replacing the domain's inbound MX records.
3. Deploy `stiltz-form-handler.js` with the `EMAIL` send binding restricted to
   Heather, using `wrangler.jsonc` or the matching dashboard settings/routes.
4. Confirm the GET health response reports `configured: true`, then send one
   explicitly authorized test inquiry and verify provider acceptance/delivery.
5. Publish the frontend only after the backend is ready. Test both public form
   pages and confirm failure never opens an email app or clears entered data.

`scripts/verify-consultation-form.cjs` tests both form pages at desktop and
mobile widths using mocked POST responses and a mocked email binding. It never
sends a real email. The honeypot and per-isolate request limiter reduce basic
spam; Cloudflare WAF rules can provide further distributed rate limiting.

## Turnstile
Both consultation forms use the managed Stiltz consultation widget for stiltzofflorida.com (including www). Public site key is embedded by prepare-production.mjs; private TURNSTILE_SECRET must be an encrypted production Worker secret, never committed. Before email delivery the Worker requires Siteverify success, an approved hostname and action consultation. Missing, expired, reused or invalid tokens fail closed. Provider outages return a retryable error without emailing. The existing honeypot and per-isolate 5/minute IP limiter remain in place; these layers reduce spam, not eliminate it.

Deploy frontend/widget first while the existing handler remains active, then deploy this enforcing handler after both live forms load the widget. Run scripts/verify-consultation-form.cjs against the built site; its challenges and email delivery are mocked and never email Heather.
