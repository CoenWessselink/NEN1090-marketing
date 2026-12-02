"""Add one preview compatibility flag and retry one verified failed deployment.

No production changes, source changes, raw API output, or automatic write retries.
https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/
https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/retry/
"""
import argparse
import copy
import json
import os
import re
import sys
import urllib.error
import urllib.request

ACCOUNT = 'f58fe559d1b5def15e9c5f964629bfe5'
PROJECT = 'nen1090-marketing'
REPOSITORY = 'CoenWessselink/NEN1090-marketing'
BRANCH = 'codex/cf-preview-compat-fix-20261202'
DEPLOYMENT = 'a521abf5-197b-4233-b786-75ab55caefea'
EXPECTED_HEAD = '90a92970f88668aee88d930dbc5f9342c36539d1'
SOURCE_BRANCH = 'codex/website-performance-20261202'
PROJECT_PATH = f'accounts/{ACCOUNT}/pages/projects/{PROJECT}'
DEPLOYMENT_PATH = f'{PROJECT_PATH}/deployments/{DEPLOYMENT}'
RETRY_PATH = DEPLOYMENT_PATH + '/retry'
PATCH = {'deployment_configs': {'preview': {'compatibility_flags': ['nodejs_compat']}}}


class FixError(Exception):
    """Fixed error categories only; no request, secret, or response contents."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class PagesClient:
    def __init__(self, token):
        self.token = token
        self.patch_attempts = 0
        self.retry_attempts = 0
        self.opener = urllib.request.build_opener(NoRedirect)

    def request(self, method, path, body=None):
        if (method, path) not in {('GET', PROJECT_PATH), ('GET', DEPLOYMENT_PATH),
                                  ('PATCH', PROJECT_PATH), ('POST', RETRY_PATH)}:
            raise FixError('UNAPPROVED_API_OPERATION')
        if method == 'GET' and body is not None:
            raise FixError('GET_BODY_REFUSED')
        if method == 'PATCH':
            if self.patch_attempts or body != PATCH:
                raise FixError('PATCH_SCOPE_OR_ATTEMPT_REFUSED')
            self.patch_attempts += 1
        if method == 'POST':
            if self.retry_attempts or body is not None:
                raise FixError('RETRY_SCOPE_OR_ATTEMPT_REFUSED')
            self.retry_attempts += 1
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


def canonical_bytes(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()


def protected_config(project):
    """Keep every field except the approved flag and volatile deployment metadata."""
    value = copy.deepcopy(project)
    for field in ('latest_deployment', 'canonical_deployment', 'modified_on'):
        value.pop(field, None)
    value['deployment_configs']['preview'].pop('compatibility_flags', None)
    return canonical_bytes(value)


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
        current = configs.get(environment)
        if not isinstance(current, dict) or current.get('compatibility_date') != '2026-12-02':
            raise FixError('COMPATIBILITY_DATE_STATE_MISMATCH')
    if configs['preview'].get('compatibility_flags') not in ([], ['nodejs_compat']):
        raise FixError('PREVIEW_FLAGS_STATE_MISMATCH')
    if configs['production'].get('compatibility_flags') != []:
        raise FixError('PRODUCTION_FLAGS_STATE_MISMATCH')


def validate_deployment(deployment, *, failed_original=False):
    metadata = (deployment.get('deployment_trigger') or {}).get('metadata') or {}
    if deployment.get('environment') != 'preview' or metadata.get('commit_hash') != EXPECTED_HEAD or metadata.get('branch') != SOURCE_BRANCH:
        raise FixError('DEPLOYMENT_IDENTITY_MISMATCH')
    if failed_original and (deployment.get('id') != DEPLOYMENT or
            (deployment.get('latest_stage') or {}).get('name') != 'deploy' or
            (deployment.get('latest_stage') or {}).get('status') != 'failure'):
        raise FixError('ORIGINAL_FAILED_DEPLOYMENT_STATE_MISMATCH')
    if not re.fullmatch(r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}', str(deployment.get('id', ''))):
        raise FixError('DEPLOYMENT_ID_INVALID')


def fix(client, *, apply=False):
    before = client.request('GET', PROJECT_PATH)
    validate_project(before)
    target = client.request('GET', DEPLOYMENT_PATH)
    validate_deployment(target, failed_original=True)
    report = {'project': PROJECT, 'target_deployment': DEPLOYMENT, 'expected_head': EXPECTED_HEAD,
              'planned_patch': PATCH, 'patch_attempts': 0, 'retry_attempts': 0}
    if before['deployment_configs']['preview']['compatibility_flags'] == ['nodejs_compat']:
        report['status'] = 'flag_already_present_no_write_or_retry'
        return report
    if not apply:
        report['status'] = 'validated_plan_no_writes'
        return report

    # Refuse concurrent configuration changes between validation and the one write.
    current = client.request('GET', PROJECT_PATH)
    validate_project(current)
    if protected_config(current) != protected_config(before) or current['deployment_configs']['preview']['compatibility_flags'] != []:
        raise FixError('CONFIGURATION_CHANGED_BEFORE_PATCH')
    patch_result = 'acknowledged'
    try:
        client.request('PATCH', PROJECT_PATH, PATCH)
    except FixError as error:
        patch_result = str(error)
        if patch_result not in ('API_REQUEST_UNCONFIRMED', 'API_RESPONSE_INVALID', 'API_RESULT_UNCONFIRMED') and not patch_result.startswith('API_HTTP_5'):
            raise FixError('PATCH_REJECTED__' + patch_result) from None
    after = client.request('GET', PROJECT_PATH)
    validate_project(after)
    if after['deployment_configs']['preview']['compatibility_flags'] != ['nodejs_compat']:
        raise FixError('READBACK_PREVIEW_FLAG_NOT_CONFIRMED__' + patch_result)
    if protected_config(before) != protected_config(after):
        raise FixError('READBACK_OTHER_CONFIGURATION_CHANGED_NO_RETRY')
    # Verify the exact original again immediately before requesting its retry.
    validate_deployment(client.request('GET', DEPLOYMENT_PATH), failed_original=True)
    report.update({'patch_attempts': client.patch_attempts, 'patch_result': patch_result,
                   'other_configuration_preserved': True, 'production_configuration_preserved': True,
                   'environment_configuration_preserved': True, 'source_configuration_preserved': True})
    try:
        retry = client.request('POST', RETRY_PATH)
    except FixError as error:
        report.update({'status': 'preview_config_verified_retry_unconfirmed',
                       'retry_attempts': client.retry_attempts, 'retry_error': str(error),
                       'automatic_second_attempt': False})
        return report
    validate_deployment(retry)
    report.update({'status': 'preview_config_verified_retry_requested', 'retry_attempts': client.retry_attempts,
                   'retry_deployment_id': retry['id'], 'retry_head': EXPECTED_HEAD,
                   'retry_stage': {key: (retry.get('latest_stage') or {}).get(key) for key in ('name', 'status')},
                   'deployment_success_claimed': False})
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
        report = fix(client, apply=args.apply)
        print(json.dumps(report, indent=2))
        return 1 if report['status'].endswith('unconfirmed') else 0
    except Exception as error:
        print(json.dumps({'status': 'stopped', 'reason': str(error) if isinstance(error, FixError) else 'UNEXPECTED_FIX_ERROR',
                          'patch_attempts': client.patch_attempts if client else 0,
                          'retry_attempts': client.retry_attempts if client else 0,
                          'automatic_second_attempt': False}))
        return 1


if __name__ == '__main__':
    sys.exit(main())
