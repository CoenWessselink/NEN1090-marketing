"""Read only WeldInspectPro Pages, DNS and mail routing; never log tokens."""
import json
import os
import re
import urllib.error
import urllib.request
from urllib.parse import urlsplit

DOMAIN = 'weldinspectpro.com'
ACCOUNT = os.environ.get('CLOUDFLARE_ACCOUNT_ID', '').strip()
TOKEN = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def get(path):
    if not TOKEN:
        return {'available': False, 'reason': 'TOKEN_MISSING'}
    request = urllib.request.Request('https://api.cloudflare.com/client/v4/' + path,
        headers={'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/json'})
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=25) as response:
            data = json.load(response)
        return {'available': data.get('success') is True, 'result': data.get('result'),
                'error_codes': [x.get('code') for x in data.get('errors', [])]}
    except urllib.error.HTTPError as error:
        return {'available': False, 'http_status': error.code}
    except Exception:
        return {'available': False, 'reason': 'REQUEST_FAILED'}

def main():
    result = {'read_only': True, 'domain': DOMAIN, 'token_present': bool(TOKEN),
              'account_present': bool(ACCOUNT)}
    if not re.fullmatch(r'[a-fA-F0-9]{32}', ACCOUNT):
        result['error'] = 'ACCOUNT_MISSING_OR_INVALID'
        print(json.dumps(result, indent=2)); return
    pages = get('accounts/' + ACCOUNT + '/pages/projects/nen1090-marketing')
    if pages['available']:
        p = pages['result'] or {}
        production = p.get('deployment_configs', {}).get('production', {})
        result['pages'] = {'available': True, 'name': p.get('name'), 'domains': p.get('domains'),
            'production_branch': p.get('production_branch'),
            'latest_deployment': {k: (p.get('canonical_deployment') or {}).get(k) for k in ('id', 'url', 'created_on')},
            'production_env_presence': {k: bool(v.get('value')) for k, v in production.get('env_vars', {}).items()
                if k in ('API_BASE_URL', 'WELDINSPECT_API_BASE_URL', 'VITE_API_BASE_URL')}}
        result['pages']['public_api_origins'] = {}
        for key in ('API_BASE_URL', 'WELDINSPECT_API_BASE_URL', 'VITE_API_BASE_URL'):
            value = (production.get('env_vars', {}).get(key) or {}).get('value', '')
            parsed = urlsplit(value)
            if parsed.scheme == 'https' and parsed.hostname and parsed.hostname.endswith('.azurewebsites.net'):
                result['pages']['public_api_origins'][key] = 'https://' + parsed.hostname + parsed.path
    else:
        result['pages'] = pages
    zones = get('zones?name=' + DOMAIN)
    if not zones['available'] or len(zones.get('result') or []) != 1:
        result['zone'] = {'available': False, 'lookup': {k:v for k,v in zones.items() if k != 'result'}}
        print(json.dumps(result, indent=2)); return
    zone = zones['result'][0]
    zone_id = zone['id']
    result['zone'] = {'available': True, 'id': zone_id, 'name': zone.get('name'), 'status': zone.get('status')}
    dns = get('zones/' + zone_id + '/dns_records?per_page=100')
    if dns['available']:
        result['dns'] = [{'id': row.get('id'), 'name': row.get('name'), 'type': row.get('type'),
            'content': row.get('content'), 'priority': row.get('priority'), 'proxied': row.get('proxied')}
            for row in dns.get('result', []) if row.get('type') in ('MX', 'TXT', 'CNAME', 'A', 'AAAA')
            and (row.get('name') in (DOMAIN, 'www.'+DOMAIN, '_dmarc.'+DOMAIN)
                 or '._domainkey.' in row.get('name',''))]
    else:
        result['dns'] = dns
    routing = get('zones/' + zone_id + '/email/routing')
    if routing['available']:
        result['email_routing'] = {k: (routing.get('result') or {}).get(k) for k in ('enabled', 'status', 'name', 'skip_wizard')}
    else:
        result['email_routing'] = routing
    rules = get('zones/' + zone_id + '/email/routing/rules?per_page=100')
    if rules['available']:
        selected = [r for r in rules.get('result', []) if any(m.get('value') in ('info@'+DOMAIN, 'dmarc@'+DOMAIN)
            for m in r.get('matchers', []))]
        result['email_rules'] = [{'id': r.get('id'), 'enabled': r.get('enabled'), 'matchers': r.get('matchers'),
            'actions': r.get('actions')} for r in selected]
    else:
        result['email_rules'] = rules
    addresses = get('accounts/' + ACCOUNT + '/email/routing/addresses?per_page=100')
    if addresses['available']:
        destinations = {v for r in result.get('email_rules', []) if isinstance(r,dict)
            for a in r.get('actions', []) for v in a.get('value', [])}
        result['destinations'] = [{'email': a.get('email'), 'verified': bool(a.get('verified'))}
            for a in addresses.get('result', []) if a.get('email') in destinations]
    else:
        result['destinations'] = addresses
    print(json.dumps(result, indent=2))

if __name__ == '__main__':
    main()
