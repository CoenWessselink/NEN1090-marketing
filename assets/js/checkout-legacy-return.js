/* Old bookmarks may return here. A URL is never proof of payment. */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const paymentId = params.get('payment_id');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId || '')) return;
  const valid = value => ['nl', 'de', 'en'].includes(value) ? value : null;
  const language = valid(params.get('lang')) || valid(location.pathname.match(/^\/(nl|de|en)\//)?.[1]) || 'nl';
  const target = new URL(`/${language}/checkout/`, location.origin);
  target.searchParams.set('payment_id', paymentId);
  target.searchParams.set('lang', language);
  location.replace(target.pathname + target.search);
})();
