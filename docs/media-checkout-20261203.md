# Checkout and genuine media — 3 December 2026

## Scope

This change starts from `d83147e7ca7045aba31f3ebd148454cebaba412c` and changes the marketing site only. It applies the shared CWS Planning / WeldInspect Pro checkout visual language, while preserving the existing WeldInspect Pro account creation, pricing, consent, receipt, retry and browser-return contracts.

The Dutch checkout and its clean-route alias retain all 19 existing fields. Optional invoice details are grouped in an accessible disclosure. The summary shows the authoritative API amount, VAT, selected period and recurring charge. On small screens the same verified method panel moves above the consent and payment button.

## Payment method discovery

The optional read-only request is:

`GET /api/v1/billing/payment-methods?amount_cents=<quoted total>&currency=EUR`

Expected response: `ok`, `available`, `provider_mode`, `methods` (`id`, `name`, `image`, `recurring_method`) and `recurring_methods`. The response must match the current quote and provider mode. Stale responses are ignored. Failure leaves the existing Mollie handoff usable and shows a factual fallback instead of inventing enabled methods.

Official bundled icons are used only for returned IDs. `ideal` is labelled `iDEAL | Wero`; a separate `wero` option is not inferred. SEPA is explained as a subsequent collection method only when direct debit and an appropriate first-payment method are returned. The actual choice remains in Mollie's hosted checkout, so no new payment-method field or payment creation behavior is introduced.

References:

- https://docs.mollie.com/reference/list-methods
- https://docs.mollie.com/docs/recurring-payments
- https://docs.mollie.com/docs/wero
- https://docs.mollie.com/changelog/ideal-logo-updated-to-ideal-wero

## Media

Three genuine Pexels sector photographs replace the previous generic sector-photo references, using local WebP files and 800px responsive variants. Real application screenshots and the existing Tasche reference are retained. The source manifest is `assets/media-sources.json`; it records authors, source URLs, licensing information, derivatives and checksums. Sector photography is described as illustrative, not as customer evidence.

The NL and EN home/demo pages include a 40-second H.264/AAC product montage, with original instrumental music, real captured demonstration screens and sector photography. Playback is controlled by the visitor; no audio or video autoplays. The player has a local poster, `preload="none"`, native controls, Dutch captions, English subtitles and a readable transcript of the on-screen text. The soundtrack has no voice-over.

## Verification

- 21 browser cases for checkout/contact behavior, including authoritative prices, unchecked consents, duplicate submissions, interrupted requests, token-only receipt retention, retry and restored-page behavior. Includes verified method discovery, unavailable discovery fallback and 320/390/1440px checkout geometry.
- 12 proxy/performance tests, including private checkout cache behavior, error sanitization and lossless screenshot preservation.
- 350 HTML pages and SEO validation: 176 canonical routes, 118 indexable pages.
- 23 route families at 320, 390, 768, 1024 and 1440px (115 layouts): no overflow, one H1, valid skip-link target and no broken loaded images.
- Real local browser decoding/playback of the new MP4 on both homepages, controls, captions, transcript, no autoplay and initial sound enabled.
- Desktop and mobile checkout, homepage and demo screenshots inspected. A legacy selector that removed checkout horizontal padding and an empty hidden image source were corrected before the final pass.

All transactional browser traffic in these tests is explicitly intercepted. These checks do not claim a live payment, merchant activation, delivered email or production deployment. Media stream and visual verification are recorded separately in the source manifest. Production verification belongs to the final integrated release.
