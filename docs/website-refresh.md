# Website refresh — 2 December 2026

## Scope and source of truth

The marketing site remains static HTML, CSS and JavaScript. The complete pages are delivered without a client framework, remote fonts or runtime stylesheet injection. `assets/css/site.css` is the shared visual system. Static page bodies remain the source of their unique content.

`scripts/refresh-site-shell.mjs` renders the common Dutch/English navigation, footer and stylesheet reference into all HTML pages. It preserves existing main element IDs, supplies valid skip links, reads language alternates independent of attribute order, adds image dimensions and defers images below the first section. It is idempotent. Run it after metadata/hreflang changes so language links use the corrected counterparts:

```sh
node scripts/refresh-site-shell.mjs
npm run validate
npm test
```

The legacy, unused CSS and animation scripts are retained as source history, but no refreshed page requests them. `site.js` enhances mobile navigation, product tabs, native image previews and only explicitly marked trial forms. Contact/demo and checkout use their respective dedicated scripts.

## Design and content decisions

- One restrained navy, blue and neutral palette, consistent headings, spacing, cards, buttons, form controls and footer across the full route collection.
- The Dutch and English home pages now have eight purposeful sections: product introduction, standards context, modules, actual product views, workflow, existing customer reference, resources and a next step.
- Pricing shows the existing monthly/yearly/enterprise choices once, one useful FAQ and a clear route to trial or checkout. Existing public prices remain €59 per user/month and €592.90 per user/year, including VAT.
- Contact, demo and trial explain their own next step and have visible labels, native validation, live status messages and an email fallback. Trial signup is explicitly 14 days with activation within 24 hours; success text says a request was received and asks the visitor to check email.
- Decorative dashboards with invented counts and response-time metrics have been replaced by actual application screenshots. Existing public customer reference copy and the Tasche Staalbouw logo are preserved.
- Mobile navigation supports keyboard and touch, closes on Escape/outside interaction and restores focus. Product tabs support arrow keys, Home and End. The native image dialog restores focus when closed. Without JavaScript, navigation and product panels stay available.
- Motion preferences are respected. Images have intrinsic dimensions and lazy loading below the first section. The main stylesheet is approximately 43 KB before transfer compression; the old homepage requested six overlapping stylesheets.

## Current application imagery

New files:

- `assets/images/screenshots/r01-projects-demo.png`
- `assets/images/screenshots/r01-dashboard-demo.png`
- `assets/images/screenshots/r01-reports-demo.png`
- `assets/videos/product-tour-r01-demo.webm`

These are direct screenshots and a screen recording of the local current R01 application, captured from application checkout commit `d729279006bda42e1795c3ce2c8ce771cfea6955`. The application DOM and CSS were not altered for the captures. All application API responses were intercepted locally and supplied with synthetic fixtures; external requests and writes were blocked. No customer session, customer document or production database was accessed. The application shows the tenant/user “Demonstratie”, example projects and example report names. Captions explicitly identify demonstration data. Quantities in these images are demonstration records, not performance or adoption claims.

The capture recipe is `scripts/capture-product-demo.mjs`. It requires an installed local application checkout and Playwright Chromium. It starts Vite on loopback port 4392, blocks all non-local requests and all API writes, captures the actual UI and writes a provenance JSON file. It does not publish or copy output into this website automatically.

```sh
APP_SOURCE_DIR=/absolute/path/to/current-app \
DEMO_CAPTURE_OUTPUT=/tmp/weldinspect-r01-demo \
node scripts/capture-product-demo.mjs
```

Set `RECORD_VIDEO=1` to also record the walkthrough; Playwright's FFmpeg dependency is then required. `PLAYWRIGHT_MODULE`, `CHROMIUM_MODULE` or `BROWSER_EXECUTABLE` may point to a shared installed runtime. Inspect each capture before copying approved assets into the website. Never substitute internal screenshots containing customer data.

## Browser verification

Run the reproducible local browser check:

```sh
node scripts/verify-website-browser.mjs
```

The script uses `@playwright/test` if available. For a shared browser runtime, set `PLAYWRIGHT_MODULE` to its module entry and either `CHROMIUM_MODULE` to an installed `@sparticuz/chromium` entry or `BROWSER_EXECUTABLE` to an installed browser. `BROWSER_AUDIT_OUTPUT` sets the report directory. No dependency or package-lock change is needed when using the shared runtime.

The script serves this checkout on an ephemeral loopback port. Every API call is fulfilled by an explicit fixture, external traffic is blocked and the local server accepts only GET/HEAD. It never sends an email, creates a real account or starts a payment.

Verified on 2 December 2026:

- Mobile menu visibility, keyboard reachability, Escape focus restoration, outside click and responsive reset.
- Keyboard product tabs, selected panel, image enlargement and focus restoration.
- Dutch/English trial validation, one request after rapid repeated submission, exact user count, queued-activation wording and existing-account recovery.
- All four contact/demo pages send only an enterprise lead; none also starts a trial.
- Without JavaScript, navigation and product information remain readable; checkout controls stay disabled and consent checkboxes stay unchecked.
- 23 route families at 320, 390, 768, 1024 and 1440 px, with reduced motion: 115 successful layout checks, no horizontal overflow, one H1, valid skip-link target, no broken loaded image and no browser JavaScript error.
- Static internal link/image/script checks across all 349 HTML pages found no missing local target or page anchor.
- `npm run validate` passes on all 349 pages. The pre-integration marketing completion validator still asks for two Dutch discovery links on the English homepage; the coordinated SEO change updates this to validate each page's own language.

This verification proves the local front-end behavior and its request contract. Provider payment settlement, activation-mail delivery, server pricing and callback/webhook processing require the coordinated backend/checkout integration and their own verification.

## Checkout integration contract

The checkout form posts to `/api/v1/billing/public-checkout`. Its `data-checkout-fields` fieldset starts disabled and must only be enabled after a valid server quote. Existing names/data hooks are preserved. `data-payment-status` is a hidden live-status panel for the checkout handler. `accepted_terms` and `accepted_direct_debit` are explicit, required and unchecked; the latter includes `data-price-total` and `data-recurring-cycle` for the displayed recurring amount/cycle. Net amounts are labeled “excl. btw”, and `data-vat-label` lets the runtime show the actual tax rate. Only Mollie is promised; the provider's page displays available methods.

The design change does not independently enable checkout. Integrate the dedicated checkout-flow, enterprise-flow and API/backend changes before validating the complete paid/trial process or deploying.
