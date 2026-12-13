// Before language.js loads (and with scripting disabled), keep the test
// site's interactive links on its paired app. Never rewrite legal evidence,
// canonical URLs or the normal customer build.
export function previewLinks(html, file, branch) {
  if (branch !== 'qa-910-1312' || (file.startsWith('legal/versions/') && !file.endsWith('/index.html'))) return html;
  const lang = html.match(/<html\b[^>]*\blang=["'](en|de|nl)\b/i)?.[1]?.toLowerCase() || 'en';
  return html.replace(/(<a\b[^>]*?\shref=["'])https:\/\/app\.weldinspectpro\.com(\/(?:login|demo)\/?(?:[?#][^"']*)?)(["'])/gi,
    (_all, start, route, quote) => {
      const url = new URL(route, 'https://qa-910-1312.nen-1090-app.pages.dev');
      if (!url.searchParams.has('lang')) url.searchParams.set('lang', lang);
      return start + url.href + quote;
    });
}
