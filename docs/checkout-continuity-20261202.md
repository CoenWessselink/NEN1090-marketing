# Checkout continuity and contact recovery — 2 December 2026

## Problem and resulting behavior

The verified starting point is marketing `main`
`813407a5588dfaa1eef0547caf65258d37063e00`. Checkout marked itself disposed on
`pagehide`, but did not resume on a persisted `pageshow`. A browser restoring
that document from its history cache could therefore leave status checks and
payment recovery inactive.

Checkout now invalidates outstanding price, status and submission callbacks
when the page is hidden. In-flight browser requests are aborted and polling is
stopped. An abort is never interpreted as proof that the server rejected a
payment: an unresolved submission retains its original UUID and exact payload
in memory.

On a persisted page return:

- An existing private receipt triggers a new status refresh for that receipt.
- An unresolved submission offers an explicit resume of the same request. The
  page does not automatically create or retry a payment.
- An unsubmitted draft keeps its entered details, fetches a fresh authoritative
  quote and clears both consents so the renewed amount is reviewed.

Stale callbacks from before the transition cannot redirect the restored page,
clear the new request's busy state or overwrite its current quote/status.
Only private receipt tokens remain in session storage; passwords and contact
data are not persisted by these changes.

Contact and demo forms previously allowed edits while submitting, then reset
the entire form when the old request completed. They now disable the submitted
controls while the request is pending. An uncertain result retains the same
request key and data and presents **Resume the same request**. A definite 422
validation rejection unlocks the fields so corrected details can be submitted.
Success still requires the durable receipt contract and still does not claim
that an email was delivered. Feedback receives keyboard focus and the form
exposes its busy state to assistive technology.

## Verification

The three new checkout lifecycle regressions failed on the baseline and passed
after the repair. They dispatch persisted `PageTransitionEvent` events in a
real Chromium page; this is a controlled lifecycle simulation, not evidence
of an iPhone/Safari session or a native BFCache hit.

All HTTP calls in the checkout suite are intercepted. Provider redirects,
quotes, contact requests and payment receipts are synthetic. No live account,
contact request, email or payment is created.

| Check | Result |
| --- | --- |
| Checkout/contact browser cases | 19 passed, including 5 new regressions |
| Responsive built-page layouts | 115 passed: 23 route families at 320, 390, 768, 1024 and 1440 pixels |
| Browser runtime errors in responsive suite | None |
| Proxy and fingerprinted asset contracts | 12 passed |
| HTML and SEO validation | 350 files, 176 canonical routes, 118 indexable pages |
| SEO regeneration | No HTML changes required |

The browser suite runs against the actual `dist` release, including its
fingerprinted scripts. Existing navigation, keyboard tabs, image previews,
video playback, trial signup, localized contact/demo, no-JavaScript fallbacks,
pricing, explicit payment consent, receipt privacy and uncertain payment
recovery checks remain in place. Asset tests retain the lossless image pixel
comparison and private cache rules. No production cache policy is changed.

Reproduce after installing the locked dependencies and Chromium:

```sh
npm run build
npm test
BROWSER_AUDIT_ROOT=dist WIP_DESIGN_ROOT=dist npm run test:browser
```

The release owner must separately verify deployment identity and public
production behavior. These client tests do not establish a successful real
charge, recurring subscription, email delivery or physical mobile-device test.

## Browser lifecycle references

- [MDN: pageshow, including restored and frozen pages](https://developer.mozilla.org/en-US/docs/Web/API/Window/pageshow_event)
- [MDN: pagehide and the history cache](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event)
- [Chrome: back/forward cache lifecycle](https://web.dev/articles/bfcache)
