"""Read one failing Pages preview and its build logs; never mutate Cloudflare."""
import json
import os
import re
import sys
import urllib.error
import urllib.request

ACCOUNT = 'f58fe559d1b5def15e9c5f964629bfe5'
PROJECT = 'nen1090-marketing'
DEPLOYMENT = 'a521abf5-197b-4233-b786-75ab55caefea'
EXPECTED_HEAD = '90a92970f88668aee88d930dbc5f9342c36539d1'
TOKEN = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()
BASE = f'accounts/{ACCOUNT}/pages/projects/{PROJECT}'
ALLOWED_PATHS = (BASE, f'{BASE}/deployments/{DEPLOYMENT}',
                 f'{BASE}/deployments/{DEPLOYMENT}/history/logs')
MAX_RESPONSE_BYTES = 3 * 1024 * 1024
REDACT = {TOKEN} if TOKEN else set()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(path):
    if path not in ALLOWED_PATHS:
        raise ValueError('Unexpected Cloudflare endpoint')
    request = urllib.request.Request(
        'https://api.cloudflare.com/client/v4/' + path, method='GET',
        headers={'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/json'})
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=25) as response:
            raw = response.read(MAX_RESPONSE_BYTES + 1)
        if len(raw) > MAX_RESPONSE_BYTES:
            return {'available': False, 'reason': 'RESPONSE_TOO_LARGE'}
        data = json.loads(raw)
        return {'available': data.get('success') is True, 'result': data.get('result'),
                'error_codes': [x.get('code') for x in data.get('errors', [])]}
    except urllib.error.HTTPError as error:
        return {'available': False, 'http_status': error.code}
    except Exception:
        return {'available': False, 'reason': 'REQUEST_FAILED'}


def remember_env_secrets(env):
    for item in (env or {}).values():
        value = item.get('value') if isinstance(item, dict) else None
        if isinstance(value, str) and len(value) >= 8:
            REDACT.add(value)


def scrub(value):
    if isinstance(value, dict):
        return {key: scrub(item) for key, item in value.items()}
    if isinstance(value, list):
        return [scrub(item) for item in value]
    if not isinstance(value, str):
        return value
    for secret in sorted(REDACT, key=len, reverse=True):
        value = value.replace(secret, '[REDACTED]')
    value = re.sub(r'(?i)\bBearer\s+\S+', 'Bearer [REDACTED]', value)
    value = re.sub(r'(?i)((?:password|secret|api[_-]?key|access[_-]?token|authorization)\s*[=:]\s*)[^\s,;]+',
                   r'\1[REDACTED]', value)
    value = re.sub(r'\b(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+|(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]+)\b',
                   '[REDACTED]', value)
    return value


def choose(source, keys):
    return {key: (source or {}).get(key) for key in keys}


def build_summary(source):
    return choose(source, ('build_command', 'destination_dir', 'root_dir', 'build_caching'))


def stage_summary(stage):
    return choose(stage, ('name', 'status', 'started_on', 'ended_on'))


def main():
    report = {'read_only': True, 'project': PROJECT, 'deployment_id': DEPLOYMENT,
              'expected_head': EXPECTED_HEAD, 'token_present': bool(TOKEN)}
    if not TOKEN or os.environ.get('CLOUDFLARE_ACCOUNT_ID', '').strip() != ACCOUNT:
        report['error'] = 'TOKEN_MISSING_OR_ACCOUNT_MISMATCH'
        print(json.dumps(report, indent=2))
        return 1

    project = get(ALLOWED_PATHS[0])
    if project['available']:
        p = project.get('result') or {}
        configs = p.get('deployment_configs') or {}
        for config in configs.values():
            remember_env_secrets(config.get('env_vars'))
        source = (p.get('source') or {}).get('config') or {}
        report['project_config'] = {
            'name': p.get('name'), 'production_branch': p.get('production_branch'),
            'build_config': build_summary(p.get('build_config')),
            'source_config': choose(source, ('production_branch', 'production_deployments_enabled',
                'preview_deployment_setting', 'preview_branch_includes', 'preview_branch_excludes')),
            'environments': {name: {
                **choose(config, ('build_image_major_version', 'compatibility_date', 'compatibility_flags')),
                'env_names': sorted((config.get('env_vars') or {}).keys()),
                'public_runtime_versions': {key: ((config.get('env_vars') or {}).get(key) or {}).get('value')
                    for key in ('NODE_VERSION', 'NPM_VERSION', 'YARN_VERSION')}
            } for name, config in configs.items() if name in ('production', 'preview')}
        }
    else:
        report['project_config'] = project

    deployment = get(ALLOWED_PATHS[1])
    identity_matches = False
    if deployment['available']:
        d = deployment.get('result') or {}
        remember_env_secrets(d.get('env_vars'))
        metadata = (d.get('deployment_trigger') or {}).get('metadata') or {}
        identity_matches = d.get('id') == DEPLOYMENT and metadata.get('commit_hash') == EXPECTED_HEAD
        report['deployment'] = {
            **choose(d, ('id', 'environment', 'url', 'created_on', 'modified_on', 'is_skipped')),
            'trigger_type': (d.get('deployment_trigger') or {}).get('type'),
            'trigger_metadata': choose(metadata, ('branch', 'commit_hash')),
            'expected_identity_matches': identity_matches,
            'build_config': build_summary(d.get('build_config')),
            'latest_stage': stage_summary(d.get('latest_stage')),
            'stages': [stage_summary(stage) for stage in d.get('stages', [])],
            'env_names': sorted((d.get('env_vars') or {}).keys())
        }
    else:
        report['deployment'] = deployment

    logs = get(ALLOWED_PATHS[2])
    if logs['available']:
        result = logs.get('result') or {}
        rows = result.get('data') or []
        indexed = list(enumerate(rows))
        selected = indexed if len(indexed) <= 600 else indexed[:100] + indexed[-500:]
        report['build_logs'] = {
            'available': True, 'total': result.get('total'), 'returned': len(rows),
            'includes_container_logs': result.get('includes_container_logs'),
            'omitted_lines': len(rows) - len(selected),
            'lines': [{'index': index, 'ts': row.get('ts'), 'line': str(row.get('line', ''))[:4000]}
                      for index, row in selected]
        }
    else:
        report['build_logs'] = logs
    report['audit_complete'] = project['available'] and deployment['available'] and logs['available'] and identity_matches
    print(json.dumps(scrub(report), indent=2))
    return 0 if report['audit_complete'] else 1


if __name__ == '__main__':
    sys.exit(main())
