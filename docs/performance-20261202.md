# Marketing website performance — 2 December 2026

## Verified starting point

Upstream `main` was `08a1d5662bb714b3f3fc0a6158a170c38f52a8f9`, tree
`1f3738918c97250dd9e42f99abf832f889e6eb7a`. The local integration commit
`824b297b8339715eaaca114912131585426f6b41` has the same complete tree. The baseline
is retained separately; the performance work never modifies that checkout.

The English homepage is `/`, and the Dutch homepage is `/nl/`. A 404 at `/en/`
is not evidence that the English website is broken. A single CDN `MISS` also
does not establish a cache defect or a need to change the Cloudflare plan.

## Changes

The build now creates content-addressed versions of the four shared CSS/JS
files. Generated HTML refers to those paths without the old manual query
version. Only those exact hash paths receive one-year immutable browser
caching. A byte change creates a different path, so new HTML cannot leave a
returning visitor pinned to an old script. Original URLs remain available with
their existing revalidation policy. HTML, API and checkout privacy rules are
preserved.

The three R01 product screenshots are also encoded as lossless WebP during the
build. Their combined size falls from 338,405 to 140,790 bytes (58.4% less),
without resizing or changing decoded pixels. In-page images and video posters
use the content-addressed WebP. Full-size preview links still open the original
PNG. Their image dimensions, alt text, priority and lazy-loading attributes
remain intact. There is no new browser dependency or change to the design.

The two collapsed homepage product videos use native `loading="lazy"`, so a
supporting browser does not download the hidden poster on initial navigation.
The poster and video remain in the HTML, with the original `preload="none"`
and controls. Browsers without native media lazy loading retain the previous
behavior. The browser regression opens both language versions and confirms
poster loading and actual decoded video playback. This optimization is not
claimed as an iPhone/Safari improvement without testing that browser.

Browser release checks now read the actual built `dist` artifact, including
the fingerprinted assets, before publication. Source validation and all
existing form/checkout tests remain in the release workflow.

## Reproducible measurements

`scripts/benchmark-performance.mjs` starts a local server for an immutable
built release. It honors that release's `_headers`, gzip and ETag/304 responses.
It uses real Chromium and reports LCP, FCP, CLS, transferred bytes, request
counts and observed long tasks. It blocks all API requests: no trial, contact,
email or payment can be created by the benchmark.

Default pages: Dutch homepage, English homepage and Dutch prices. Each is
measured three times on both profiles, first with a new browser cache and then
by an ordinary revisit in the same context. Cold and warm samples are reported
separately. A warm revisit is not a forced reload.

| Profile | Viewport | Pixel ratio | Download | Latency | CPU factor |
| --- | --- | --- | --- | --- | --- |
| Desktop | 1440 × 960 | 1 | 10 Mbit/s | 40 ms | 1 |
| Mobile lab | 390 × 844 | 2 | 1.6 Mbit/s | 150 ms | 4 |

Example command:

```sh
PERF_SITE_ROOT=/absolute/baseline/dist PERF_LABEL=baseline \
PERF_OUTPUT=/absolute/audit/website-performance \
node scripts/benchmark-performance.mjs
```

Run the same command against the candidate release with `PERF_LABEL=candidate`.
Use the JSON output for the comparison, retain the exact `release.json`
revision, and compare the medians per page/profile/cache condition. Rebuild the
baseline and candidate with the same locked tooling. The measurements are lab
results, not production user percentiles, iPhone measurements, a Lighthouse
score or an application/API/Azure benchmark. A faster website result must not
be represented as a faster signed-in application.

The additional `performance-assets.test.mjs` regression decodes all three
screenshots and compares every pixel, verifies the unchanged script/CSS bytes
and zoom links, checks that existing private cache rules are retained, and
proves that a changed script receives a new referenced content hash.

## References

- [Cloudflare Pages headers and immutable fingerprinted assets](https://developers.cloudflare.com/pages/configuration/headers/)
- [Cloudflare Pages serving, ETags and caching](https://developers.cloudflare.com/pages/configuration/serving-pages/)
- [Web.dev: optimize LCP](https://web.dev/articles/optimize-lcp)
- [Chrome: native video and audio lazy loading](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/lazy-load-video-and-audio)

Production deployment, live release identity and live cache headers must be
verified by the release owner after merging; local browser results alone do
not establish a successful production rollout.
