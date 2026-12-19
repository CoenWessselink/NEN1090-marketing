"""Generate real language URLs from reviewed UI translations (requires lxml).

Run the catalog builder first. Existing original page bodies and legal documents
are preserved. New translated variants keep forms, IDs, values and API routes.
"""
import copy
import html
import json
import pathlib
import re
import sys
from urllib.parse import urlsplit, urlunsplit
from lxml import etree
from lxml import html as dom

ROOT = pathlib.Path(__file__).resolve().parents[1]
ORIGIN = 'https://weldinspectpro.com'
bundle = (ROOT / 'assets/i18n/catalog.js').read_text()
CATALOG = json.loads(bundle.split('window.WIP_TEXTS = ', 1)[1].split(';\n', 1)[0])
records = json.loads((ROOT / 'scripts/i18n/pages.json').read_text())
by_path = {urlsplit(item['canonical']).path.rstrip('/') or '/': item for item in records}
protected = {'/legal', '/terms', '/privacy', '/dpa', '/acceptable-use', '/billing-refund-policy', '/service-availability', '/cookies', '/subprocessors', '/nl/privacy', '/nl/algemene-voorwaarden'}
redirect_aliases = {'/contact-v2': '/contact', '/nl/contact-v2': '/nl/contact', '/nl/contact-sales': '/nl/contact'}
core = {'/': '/nl/', '/demo': '/nl/demo', '/trial': '/nl/trial', '/contact': '/nl/contact', '/pricing': '/nl/prijzen', '/checkout': '/nl/checkout'}
pairs = {'/' + a: '/' + b for a, b in json.loads((ROOT / 'scripts/i18n/route-pairs.json').read_text()).items()}
pairs.update(core)
normalise = lambda value: re.sub(r'\s+', ' ', value or '').strip()
missing = set()

def translate(value, language):
    key = normalise(value)
    if not key:
        return value
    found = CATALOG.get(key, {}).get(language)
    if found is None:
        if re.search(r'[A-Za-zÀ-ž]', key) and not key.startswith(('https://', 'http://', 'mailto:')):
            missing.add((language, key))
        return value
    return re.match(r'^\s*', value).group() + found + re.search(r'\s*$', value).group()

def page_tree(record):
    return dom.document_fromstring((ROOT / record['file']).read_text())

def translated_tree(record, language):
    tree = page_tree(record)
    tree.set('lang', language)
    for element in tree.iter():
        if not isinstance(element.tag, str):
            continue
        if element.tag not in ('script', 'style', 'textarea') and not element.xpath('ancestor::script|ancestor::style|ancestor::textarea'):
            if element.text:
                element.text = translate(element.text, language)
            for name in ('alt', 'title', 'aria-label', 'placeholder'):
                if element.get(name):
                    element.set(name, translate(element.get(name), language))
        if element.tail and not element.xpath('ancestor::script|ancestor::style|ancestor::textarea'):
            element.tail = translate(element.tail, language)
        if element.tag == 'meta' and (element.get('name') == 'description' or element.get('property') in ('og:title', 'og:description')):
            element.set('content', translate(element.get('content', ''), language))
    return tree

groups = []
used = set()
for path, record in by_path.items():
    if record['lang'] != 'en' or path in protected or path in redirect_aliases or ('--all' not in sys.argv and path not in core):
        continue
    dutch = pairs.get(path)
    if dutch and dutch.rstrip('/') in by_path:
        dutch = by_path[dutch.rstrip('/')]['canonical'].removeprefix(ORIGIN)
    elif path == '/':
        dutch = '/nl/'
    else:
        dutch = '/nl' + path
    german = '/de/' if path == '/' else '/de' + path
    group = {'en': record['canonical'].removeprefix(ORIGIN), 'nl': dutch, 'de': german}
    groups.append((record, group))
    used.update(value.rstrip('/') or '/' for value in group.values())
if '--all' in sys.argv:
    for path, record in by_path.items():
        if not record['lang'].startswith('nl') or path in used or path in protected or path in redirect_aliases or not path.startswith('/nl/'):
            continue
        # Lookup keys omit the trailing slash. Directory indexes such as
        # /nl/gidsen/ need it in translated URLs to avoid a Pages redirect.
        suffix = urlsplit(record['canonical']).path.removeprefix('/nl')
        group = {'nl': record['canonical'].removeprefix(ORIGIN), 'en': '/en' + suffix, 'de': '/de' + suffix}
        groups.append((record, group))
        used.update(value.rstrip('/') or '/' for value in group.values())

route_map = {}
for record, group in groups:
    for value in group.values():
        route_map[value.rstrip('/') or '/'] = group
for alias, destination in redirect_aliases.items():
    if destination in route_map:
        route_map[alias] = route_map[destination]

def localise_url(value, language):
    parts = urlsplit(value)
    if parts.path.startswith('/legal/versions/'):
        return value
    if parts.netloc and parts.netloc not in ('weldinspectpro.com', 'www.weldinspectpro.com'):
        return value
    if parts.scheme and (parts.scheme != 'https' or not parts.netloc):
        return value
    if not parts.path.startswith('/'):
        return value
    canonical = re.sub(r'/index\.html$|\.html$', '', parts.path).rstrip('/') or '/'
    selected = route_map.get(canonical, {}).get(language)
    if selected:
        parts = parts._replace(path=selected)
    return urlunsplit(parts)

def localise_schema(item, language, path, title, description):
    if isinstance(item, list):
        return [localise_schema(value, language, path, title, description) for value in item]
    if not isinstance(item, dict):
        return item
    result = {key: localise_schema(value, language, path, title, description) for key, value in item.items()}
    for key in ('name', 'headline', 'description', 'text'):
        if isinstance(result.get(key), str) and normalise(result[key]) in CATALOG:
            result[key] = CATALOG[normalise(result[key])].get(language, result[key])
    if result.get('@type') == 'WebPage':
        result.update(name=title, description=description, url=ORIGIN + path, inLanguage=language)
    elif 'inLanguage' in result:
        result['inLanguage'] = language
    if result.get('@type') == 'ListItem' and isinstance(result.get('item'), str):
        result['item'] = localise_url(result['item'], language)
    return result

def metadata(tree, path, language):
    tree.set('lang', language)
    for element in tree.xpath('//link[@rel="alternate"]'):
        element.getparent().remove(element)
    for element in tree.xpath('//link[@rel="canonical"]'):
        element.set('href', ORIGIN + path)
    for element in tree.xpath('//meta[@property="og:url"]'):
        element.set('content', ORIGIN + path)
    for element in tree.xpath('//meta[@property="og:locale"]'):
        element.set('content', {'en': 'en_GB', 'nl': 'nl_NL', 'de': 'de_DE'}[language])
    title = ''.join(tree.xpath('//title/text()'))
    description = next(iter(tree.xpath('//meta[@name="description"]/@content')), '')
    for element in tree.xpath('//script[@type="application/ld+json"]'):
        try:
            data = json.loads(element.text or '')
        except ValueError:
            continue
        element.text = json.dumps(localise_schema(data, language, path, title, description), ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    for anchor in tree.xpath('//a[@href]'):
        anchor.set('href', localise_url(anchor.get('href'), language))
    return tree

def serialise(tree):
    text = '<!doctype html>\n' + dom.tostring(tree, encoding='unicode', method='html') + '\n'
    return re.sub(r'(?m)^[ \t]+$', '', text)

def write_page(path, tree):
    destination = ROOT / (path.lstrip('/').rstrip('/') + '/index.html' if path != '/' else 'index.html')
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(serialise(tree))

created = []
for source, group in groups:
    for language, path in group.items():
        existing = by_path.get(path.rstrip('/') or '/')
        if existing and path != '/checkout':
            continue
        # Replace the historic English -> Dutch checkout redirect with the
        # complete checkout form; all prices still come from the billing API.
        template = by_path['/nl/checkout'] if path in ('/checkout', '/de/checkout') else source
        before = len(missing)
        tree = metadata(translated_tree(template, language), path, language)
        if len(missing) > before:
            raise SystemExit('Missing translations for generated page ' + path + ':\n' + '\n'.join(text for lang, text in sorted(missing)))
        write_page(path, tree)
        if path == '/checkout':
            (ROOT / 'checkout.html').write_text(serialise(tree))
        created.append(path)

# Explicit English checkout is also accepted by payment return URLs.
en_tree = metadata(translated_tree(by_path['/nl/checkout'], 'en'), '/en/checkout', 'en')
write_page('/en/checkout', en_tree)
route_map['/en/checkout'] = {'nl': '/nl/checkout', 'en': '/en/checkout', 'de': '/de/checkout'}

# Keep structured data in the language of each original page as well. Only the
# source-controlled JSON-LD blocks are replaced; the original page body and
# normative legal documents are not rewritten by this step.
for record in records:
    path = urlsplit(record['canonical']).path
    if (path.rstrip('/') or '/') in protected:
        continue
    language = record['lang'][:2]
    filenames = {ROOT / record['file']}
    alias = ROOT / (path.lstrip('/').rstrip('/') + '/index.html' if path != '/' else 'index.html')
    if alias.exists():
        filenames.add(alias)
    for filename in filenames:
        text = filename.read_text()
        # Language groups use the same two-letter tags on every original and
        # generated page; a historic nl-NL tag must not remove reciprocal nl
        # annotations during the normal SEO pass.
        text = re.sub(r'(<html\b[^>]*\blang=[\"\'])[^\"\']*([\"\'])', lambda match: match[1] + language + match[2], text, count=1, flags=re.I)
        tree = dom.document_fromstring(text)
        title = ''.join(tree.xpath('//title/text()'))
        description = next(iter(tree.xpath('//meta[@name="description"]/@content')), '')
        def schema_block(match):
            try:
                original = json.loads(match[2])
            except ValueError:
                return match[0]
            translated = localise_schema(original, language, path, title, description)
            return match[1] + json.dumps(translated, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + match[3]
        text = re.sub(r'(<script\b[^>]*type=[\"\']application/ld\+json[\"\'][^>]*>)(.*?)(</script>)', schema_block, text, flags=re.I | re.S)
        filename.write_text(text)

# Reciprocal hreflang is added only between real, indexable language variants.
for source, group in groups:
    available = []
    for language, path in group.items():
        canonical = path.rstrip('/') or '/'
        record = by_path.get(canonical)
        filename = record['file'] if record else path.lstrip('/').rstrip('/') + '/index.html'
        source_text = (ROOT / filename).read_text()
        if not re.search(r'<meta\b[^>]*name=[\"\']robots[\"\'][^>]*content=[\"\'][^\"\']*noindex', source_text, re.I):
            available.append((language, path))
    if len(available) < 2:
        continue
    markup = ''.join(f'<link rel="alternate" hreflang="{language}" href="{ORIGIN}{path}">' for language, path in available)
    default = next((path for language, path in available if language == 'en'), available[0][1])
    markup += f'<link rel="alternate" hreflang="x-default" href="{ORIGIN}{default}">'
    for language, path in available:
        record = by_path.get(path.rstrip('/') or '/')
        filenames = [ROOT / record['file']] if record else []
        clean = ROOT / (path.lstrip('/').rstrip('/') + '/index.html' if path != '/' else 'index.html')
        if clean.exists() and clean not in filenames:
            filenames.append(clean)
        for filename in filenames:
            text = filename.read_text()
            text = re.sub(r'<link\b(?=[^>]*\brel=[\"\']alternate[\"\'])[^>]*>', '', text, flags=re.I)
            filename.write_text(text.replace('</head>', markup + '\n</head>'))
(ROOT / 'scripts/i18n/route-map.json').write_text(json.dumps(route_map, ensure_ascii=False, indent=2) + '\n')
print(f'Generated {len(created) + 1} language pages with {len(route_map)} connected language routes.')
