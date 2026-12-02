"""Set the existing Pages proxy's public API origin in preview only.

One guarded PATCH; no deployment, production mutation, secret copying, or retry.
"""
import argparse
import copy
import json
import os
import sys
import urllib.error
import urllib.request

ACCOUNT = 'f58fe559d1b5def15e9c5f964629bfe5'
PROJECT = 'nen1090-marketing'
REPOSITORY = 'CoenWessselink/NEN1090-marketing'
BRANCH = 'codex/cf-preview-api-config-20261202'
API_ORIGIN = 'https://nen1090-api-prod-f5ddagedbrftb4ew.westeurope-01.azurewebsites.net'
PROJECT_PATH = f'accounts/{ACCOUNT}/pages/projects/{PROJECT}'
API_BINDING = {'type': 'plain_text', 'value': API_ORIGIN}


class FixError(Exception):
    """Only fixed categories may leave the client; never raw provider output."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class PagesClient:
    def __init__(self, token):
        self.token = token
        self.patch_attempts = 0
        self.approved_patch = None
        self.opener = urllib.request.build_opener(NoRedirect)

    def request(self, method, path, body=None):
        if path != PROJECT_PATH or method not in ('GET', 'PATCH'):
            raise FixError('UNAPPROVED_API_OPERATION')
        if method == 'GET' and body is not None:
            raise FixError('GET_BODY_REFUSED')
        if method == 'PATCH':
            if self.patch_attempts or self.approved_patch is None or body != self.approved_patch:
                raise FixError('PATCH_SCOPE_OR_ATTEMPT_REFUSED')
            self.patch_attempts += 1
        request = urllib.request.Request(
            'https://api.cloudflare.com/client/v4/' + path, method=method,
            data=json.dumps(body).encode() if body is not None else None,
            headers={'Authorization': 'Bearer ' + self.token, 'Accept': 'application/json',
                     'Content-Type': 'application/json'})
        try:
            with self.opener.open(request, timeout=25) as response:
                raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise FixError('API_RESPONSE_TOO_LARGE')
            data = json.loads(raw)
        except urllib.error.HTTPError as error:
            raise FixError('API_HTTP_' + str(error.code)) from None
        except (urllib.error.URLError, TimeoutError, OSError):
            raise FixError('API_REQUEST_UNCONFIRMED') from None
        except (ValueError, UnicodeError):
            raise FixError('API_RESPONSE_INVALID') from None
        if not isinstance(data, dict) or data.get('success') is not True or not isinstance(data.get('result'), dict):
            raise FixError('API_RESULT_UNCONFIRMED')
        return data['result']


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


def protected_config(project):
    value = copy.deepcopy(project)
    for key in ('latest_deployment', 'canonical_deployment', 'modified_on'):
        value.pop(key, None)
    value['deployment_configs']['preview']['env_vars'].pop('API_BASE_URL', None)
    return canonical(value)


def validate_project(project):
    source = project.get('source') or {}
    config = source.get('config') or {}
    build = project.get('build_config') or {}
    if project.get('name') != PROJECT or project.get('subdomain') != PROJECT + '.pages.dev' or not project.get('id'):
        raise FixError('PROJECT_IDENTITY_MISMATCH')
    if source.get('type') != 'github' or str(config.get('owner', '')).lower() != 'coenwessselink' or config.get('repo_name') != 'NEN1090-marketing' or str(config.get('repo_id')) != '1156612990':
        raise FixError('SOURCE_REPOSITORY_MISMATCH')
    if project.get('production_branch') != 'main' or config.get('production_branch') != 'main' or config.get('production_deployments_enabled') is not False:
        raise FixError('PRODUCTION_SOURCE_STATE_MISMATCH')
    if build.get('build_command') != 'npm run build' or build.get('destination_dir') != 'dist' or build.get('root_dir') not in (None, '', '.', '/'):
        raise FixError('BUILD_CONFIG_STATE_MISMATCH')
    configs = project.get('deployment_configs') or {}
    for environment in ('preview', 'production'):
        if not isinstance(configs.get(environment), dict) or configs[environment].get('compatibility_date') != '2026-12-02':
            raise FixError('COMPATIBILITY_DATE_STATE_MISMATCH')
    if configs['preview'].get('compatibility_flags') != ['nodejs_compat'] or configs['production'].get('compatibility_flags') != []:
        raise FixError('COMPATIBILITY_FLAGS_STATE_MISMATCH')
    production_binding = (configs['production'].get('env_vars') or {}).get('API_BASE_URL') or {}
    if production_binding.get('type') != 'plain_text' or production_binding.get('value', '').rstrip('/') != API_ORIGIN:
        raise FixError('PRODUCTION_PUBLIC_API_ORIGIN_NOT_CONFIRMED')
    preview = configs['preview'].get('env_vars')
    if not isinstance(preview, dict) or set(preview) not in ({'BACKEND_API_BASE'}, {'BACKEND_API_BASE', 'API_BASE_URL'}):
        raise FixError('PREVIEW_BINDING_SET_CHANGED')
    for name, binding in preview.items():
        if not isinstance(binding, dict) or set(binding) != {'type', 'value'} or binding.get('type') != 'plain_text' or not isinstance(binding.get('value'), str):
            raise FixError('PREVIEW_SECRET_OR_UNKNOWN_BINDING_REFUSED')
        if name == 'API_BASE_URL' and binding != API_BINDING:
            raise FixError('PREVIEW_API_ORIGIN_ALREADY_DIFFERS')


def fix(client, *, apply=False):
    before = client.request('GET', PROJECT_PATH)
    validate_project(before)
    preview = before['deployment_configs']['preview']['env_vars']
    report = {'project': PROJECT, 'preview_binding': 'API_BASE_URL', 'public_api_origin': API_ORIGIN,
              'patch_attempts': 0, 'deployment_requests': 0, 'automatic_second_attempt': False}
    if preview.get('API_BASE_URL') == API_BINDING:
        report['status'] = 'preview_api_already_correct_no_write'
        return report
    if not apply:
        report['status'] = 'validated_plan_no_writes'
        return report
    current = client.request('GET', PROJECT_PATH)
    validate_project(current)
    if protected_config(current) != protected_config(before) or 'API_BASE_URL' in current['deployment_configs']['preview']['env_vars']:
        raise FixError('CONFIGURATION_CHANGED_BEFORE_PATCH')
    # Pages PATCH updates individual environment keys; deletion requires null.
    # Do not echo existing bindings: a concurrent edit must not be overwritten.
    patch = {'deployment_configs': {'preview': {'env_vars': {'API_BASE_URL': copy.deepcopy(API_BINDING)}}}}
    client.approved_patch = copy.deepcopy(patch)
    patch_result = 'acknowledged'
    try:
        client.request('PATCH', PROJECT_PATH, patch)
    except FixError as error:
        patch_result = str(error)
        if patch_result not in ('API_REQUEST_UNCONFIRMED', 'API_RESPONSE_INVALID', 'API_RESULT_UNCONFIRMED') and not patch_result.startswith('API_HTTP_5'):
            raise FixError('PATCH_REJECTED__' + patch_result) from None
    after = client.request('GET', PROJECT_PATH)
    validate_project(after)
    if after['deployment_configs']['preview']['env_vars'].get('API_BASE_URL') != API_BINDING:
        raise FixError('READBACK_PREVIEW_API_NOT_CONFIRMED__' + patch_result)
    if protected_config(after) != protected_config(before):
        raise FixError('READBACK_OTHER_CONFIGURATION_CHANGED')
    report.update({'status': 'preview_api_verified', 'patch_attempts': client.patch_attempts,
                   'patch_result': patch_result, 'other_configuration_preserved': True,
                   'production_configuration_preserved': True, 'existing_preview_bindings_preserved': True})
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    client = None
    try:
        if os.environ.get('CLOUDFLARE_ACCOUNT_ID', '').strip() != ACCOUNT:
            raise FixError('ACCOUNT_IDENTITY_MISMATCH')
        token = os.environ.get('CLOUDFLARE_API_TOKEN', '').strip()
        if not token:
            raise FixError('TOKEN_MISSING')
        if args.apply and (os.environ.get('GITHUB_REPOSITORY') != REPOSITORY or
                os.environ.get('GITHUB_REF') != 'refs/heads/' + BRANCH or
                os.environ.get('GITHUB_EVENT_NAME') != 'push' or os.environ.get('GITHUB_RUN_ATTEMPT') != '1'):
            raise FixError('UNAPPROVED_EXECUTION_CONTEXT')
        client = PagesClient(token)
        print(json.dumps(fix(client, apply=args.apply), indent=2))
        return 0
    except Exception as error:
        print(json.dumps({'status': 'stopped', 'reason': str(error) if isinstance(error, FixError) else 'UNEXPECTED_FIX_ERROR',
                          'patch_attempts': client.patch_attempts if client else 0,
                          'deployment_requests': 0, 'automatic_second_attempt': False}))
        return 1


if __name__ == '__main__':
    sys.exit(main())
