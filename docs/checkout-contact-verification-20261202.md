# Checkout, contact and API proxy verification — 2 December 2026

## Scope and evidence

This change connects the revised marketing forms to the durable public billing
and marketing lead contracts. It changes no HTML, CSS, trial signup flow, payment
provider configuration, DNS, production data or email delivery configuration.

The browser suite passed **14 of 14 cases** against the revised design HTML
(design commit `310700f31c385ff6226dc4158903db56ae77c13e`). The proxy suite passed
**11 of 11 cases**. Every browser HTTP request, including analytics and the
Mollie redirect, was intercepted locally. All account, contact and payment data
in these tests are synthetic. These results prove the client/proxy behavior
against the API contract; they do not prove a real charge, subscription or email
delivery. No real payment, signup, contact request or email was sent by these
tests.

## File manifest

| File | Resulting behavior |
| --- | --- |
| `assets/js/checkout-flow.js` | Authoritative quotes, explicit consent, receipt recovery, verified payment status and bounded polling |
| `assets/js/enterprise-flow.js` | Durable contact/demo/enterprise lead receipts, localized messages and idempotent retries |
| `functions/api/[[path]].js` | Configured HTTPS Azure upstream, explicit origins/headers, private receipt forwarding and sanitized errors |
| `tests/marketing-checkout.browser.cjs` | Browser contract tests with all transport intercepted |
| `tests/marketing-proxy.test.mjs` | Node tests for proxy origin, routing, confidentiality and header behavior |
| `.gitignore` | Generated browser results stay outside source control |

## Checkout behavior

- The form stays disabled until `public-quote` returns a valid price and usable
  provider configuration. On the production marketing hosts, a test provider key
  cannot enable payment. An unavailable service is explained with a contact link.
- Displayed amounts come from server cents. The order subtotal uses the server's
  rounding; it is not reconstructed from the rounded net price per seat. For
  example, the 100-seat monthly fixture is €5,900.00 gross and €4,876.03 net.
- A plan or seat change clears both consents and fetches a fresh quote. Failed or
  invalid quotes never fall back to guessed prices.
- The account password is submitted only in the POST JSON body. Client guidance
  matches the server's 10–200 character, mixed-case, number and special-character
  requirements; the server remains authoritative.
- Initial checkout sends the accepted server total, explicit terms/recurring
  consent and a cryptographically generated UUID. Duplicate submits are blocked.
- An uncertain response retains the exact request and UUID in memory. The user
  can resume that same request. After a retry timeout, looking up the old canceled
  receipt cannot create a second retry with a different UUID.
- Session storage contains only a receipt token under `wip:checkout:<payment_id>`.
  Passwords, account fields and contact fields are never stored. Tokens never
  appear in URLs. A provider recovery error can supply the private receipt before
  the initial request is resumed.
- The return URL contains only the payment ID. The server verifies its private
  token through `X-Checkout-Token`; `paid` or `success` query parameters never
  constitute payment evidence. Initial status refresh is followed by at most
  eight automatic status reads. Manual refresh remains available.
- Paid and subscription-ready are separate states. The ready message requires
  `payment_confirmed` and `provider_subscription_ready` to both be true. Pending
  subscription setup explicitly tells the user not to pay again. Test receipts
  are labeled as tests.
- Canceled, failed or expired payments require fresh unchecked consent before a
  retry. The retry uses the private receipt and a new UUID, without creating a
  second signup payload.
- Payment navigation permits only HTTPS `mollie.com`, `www.mollie.com` and
  `checkout.mollie.com`, with no credentials or nondefault port. Account links use
  the fixed owned app login route without arbitrary redirect parameters.

## Contact and demo behavior

`data-enterprise-form` is bound once. The handler supports both legacy field
names and the revised `teamSize` and `standard` fields. `data-form-purpose`
preserves contact/demo/enterprise intent. Numeric team sizes map to
`estimated_users`; workflow maps to `workflow`.

Success is shown only for a real receipt containing `ok: true`,
`status: "received"`, a valid UUID `lead_id`, and the new `email_delivery` marker.
The message confirms receipt with its reference; it does not claim email was
sent or delivered. The same unchanged request retains its UUID after an error.
No trial or account is created by the contact/demo handler.

## Proxy behavior

- `API_BASE_URL`, `VITE_API_BASE_URL` or `WELDINSPECT_API_BASE_URL` must identify
  an HTTPS Azure App Service origin, without credentials, path, query or fragment.
  There is no implicit production fallback in this marketing proxy.
- CORS allows the three owned public/app origins and this project's Cloudflare
  Pages preview hosts. Foreign or `null` origins are rejected before contacting
  the API. Preflight allows a fixed header list including `X-Checkout-Token`.
- Request credentials are forwarded only to the configured upstream. Caller
  `X-Forwarded-For` is discarded; only the edge's `CF-Connecting-IP` becomes the
  API's client address. No new rate-limiting architecture is introduced.
- API responses are never cached and carry `noindex, nofollow`. Private recovery
  tokens survive expected provider timeout responses. Generic server failures,
  raw exception details, upstream addresses and validation input values are not
  returned to the browser. Download content types and filenames are preserved.
- Owned API redirects remain on the incoming marketing origin. External API
  redirects and encoded path traversal are rejected.

## Reproduce the checks

Install the project's dependencies and a Playwright Chromium browser, then run:

```sh
node --test tests/marketing-proxy.test.mjs
node tests/marketing-checkout.browser.cjs
```

The browser runner normally uses the integrated HTML in its own repository. For
separate worktrees, `WIP_DESIGN_ROOT` can point at the design HTML. Optional
`PLAYWRIGHT_MODULE` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` specify runtime locations.
`WIP_TEST_RESULTS` overrides the default `test-results/checkout-flow.json` report.
The test cases do not require a live API, Mollie key or mail service.

## Integration requirements and remaining live checks

Integrate with the revised checkout fieldset/status hooks and unchecked required
consents. The checkout HTML password helper must include the same requirements.
The revised `site.js` must bind only explicit trial forms so contact/demo forms
are never handled twice. The durable lead backend migration is required before
contact receipts can be confirmed.

The quote's terms URL is used only when it belongs to the current website origin;
the HTML fallback is `/terms`. Align `BILLING_TERMS_URL` and the backend default
with the actual legal page.

Deployment still requires live read-only checks of the proxy configuration and
quote/status behavior. A working production charge/subscription cannot be
claimed while the production provider is in test mode or `checkout_configured`
is false. Email delivery must be verified separately through the configured mail
service; durable lead receipt alone is not delivery evidence.
