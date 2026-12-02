"""Configure only the approved Pages project; never deploy or log secret values.

Cloudflare documents PATCH /accounts/{account_id}/pages/projects/{project_name}
with Pages Write permission and optional build/source configuration fields:
https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys
import urllib.error
import urllib.request


ACCOUNT = "f58fe559d1b5def15e9c5f964629bfe5"
PROJECT = "nen1090-marketing"
DOMAIN = "weldinspectpro.com"
REPOSITORY = "CoenWessselink/NEN1090-marketing"
BRANCH = "codex/configure-pages-release-20261202"
PROJECT_PATH = f"accounts/{ACCOUNT}/pages/projects/{PROJECT}"
DOMAIN_PATH = PROJECT_PATH + "/domains/" + DOMAIN
PATCH = {
    "build_config": {"build_command": "npm run build", "destination_dir": "dist"},
    "source": {"type": "github", "config": {"production_deployments_enabled": False}},
    "deployment_configs": {
        "production": {"compatibility_date": "2026-12-02"},
        "preview": {"compatibility_date": "2026-12-02"},
    },
}
CONFIG_FIELDS = ("id", "name", "subdomain", "production_branch", "domains", "build_config", "source", "deployment_configs")


class ConfigurationError(Exception):
    """Contains only a fixed error category, never request/response contents."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class PagesClient:
    def __init__(self, token: str):
        self.token = token
        self.patch_attempts = 0
        self.opener = urllib.request.build_opener(NoRedirect)

    def request(self, method: str, path: str, body: dict | None = None):
        if (method, path) not in {("GET", PROJECT_PATH), ("GET", DOMAIN_PATH), ("PATCH", PROJECT_PATH)}:
            raise ConfigurationError("UNAPPROVED_API_OPERATION")
        if method == "PATCH":
            if self.patch_attempts or body != PATCH:
                raise ConfigurationError("PATCH_SCOPE_OR_ATTEMPT_REFUSED")
            self.patch_attempts += 1
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            "https://api.cloudflare.com/client/v4/" + path, data=data, method=method,
            headers={"Authorization": "Bearer " + self.token, "Accept": "application/json", "Content-Type": "application/json"},
        )
        try:
            with self.opener.open(req, timeout=20) as response:
                raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise ConfigurationError("API_RESPONSE_TOO_LARGE")
            result = json.loads(raw)
        except urllib.error.HTTPError as error:
            raise ConfigurationError("API_HTTP_" + str(error.code)) from None
        except (urllib.error.URLError, TimeoutError, OSError):
            raise ConfigurationError("API_REQUEST_UNCONFIRMED") from None
        except (ValueError, UnicodeError):
            raise ConfigurationError("API_RESPONSE_INVALID") from None
        if not isinstance(result, dict) or result.get("success") is not True or not isinstance(result.get("result"), dict):
            raise ConfigurationError("API_RESULT_UNCONFIRMED")
        return result["result"]


def validate_identity(project: dict, domain: dict) -> None:
    source = project.get("source") or {}
    config = source.get("config") or {}
    build = project.get("build_config")
    if project.get("name") != PROJECT or project.get("subdomain") != PROJECT + ".pages.dev" or not project.get("id"):
        raise ConfigurationError("PROJECT_IDENTITY_MISMATCH")
    if source.get("type") != "github" or str(config.get("owner", "")).lower() != "coenwessselink" or config.get("repo_name") != "NEN1090-marketing" or str(config.get("repo_id")) != "1156612990":
        raise ConfigurationError("SOURCE_REPOSITORY_MISMATCH")
    if project.get("production_branch") != "main" or config.get("production_branch") != "main":
        raise ConfigurationError("PRODUCTION_BRANCH_MISMATCH")
    if DOMAIN not in project.get("domains", []) or domain.get("name") != DOMAIN or domain.get("status") != "active":
        raise ConfigurationError("APEX_DOMAIN_NOT_ACTIVE")
    if not isinstance(build, dict) or build.get("root_dir") not in (None, "", ".", "/"):
        raise ConfigurationError("UNEXPECTED_BUILD_ROOT")
    if type(config.get("production_deployments_enabled")) is not bool:
        raise ConfigurationError("NATIVE_PRODUCTION_SWITCH_NOT_EXPOSED")
    if not isinstance(project.get("deployment_configs"), dict):
        raise ConfigurationError("DEPLOYMENT_CONFIG_NOT_READABLE")
    for environment in ("production", "preview"):
        deployment = project["deployment_configs"].get(environment)
        if not isinstance(deployment, dict):
            raise ConfigurationError("DEPLOYMENT_ENVIRONMENT_NOT_READABLE")
        if any(flag in (deployment.get("compatibility_flags") or []) for flag in ("no_nodejs_compat", "no_nodejs_compat_v2")):
            raise ConfigurationError("NODE_COMPATIBILITY_EXPLICITLY_DISABLED")


def intended(project: dict) -> bool:
    return (all(project["build_config"].get(key) == value for key, value in PATCH["build_config"].items())
            and project["source"]["config"]["production_deployments_enabled"] is False
            and all(project["deployment_configs"][environment].get("compatibility_date") == "2026-12-02" for environment in ("production", "preview")))


def protected_config(project: dict) -> dict:
    """Compare all other configuration in memory; never print env/secret data."""
    result = copy.deepcopy({key: project.get(key) for key in CONFIG_FIELDS})
    for key in PATCH["build_config"]:
        result["build_config"].pop(key, None)
    result["source"]["config"].pop("production_deployments_enabled", None)
    for environment in ("production", "preview"):
        result["deployment_configs"][environment].pop("compatibility_date", None)
    return result


def safe_state(project: dict) -> dict:
    build = project["build_config"]
    command = build.get("build_command")
    output = build.get("destination_dir")
    # Even a pre-existing inline build command could contain credentials.
    return {
        "build_command": command if command in (None, "", "npm run build") else "other_command_not_logged",
        "destination_dir": output if output in (None, "", ".", "/", "dist", "public", "build") else "other_directory_not_logged",
        "root_dir": build.get("root_dir"),
        "production_deployments_enabled": project["source"]["config"]["production_deployments_enabled"],
        "compatibility_dates": {environment: value if value is None or re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(value)) else "unexpected_date_not_logged"
                                for environment in ("production", "preview")
                                for value in [project["deployment_configs"][environment].get("compatibility_date")]},
    }


def configure(client: PagesClient, *, apply: bool = False) -> dict:
    before = client.request("GET", PROJECT_PATH)
    validate_identity(before, client.request("GET", DOMAIN_PATH))
    report = {"project": PROJECT, "repository": REPOSITORY, "production_branch": "main", "apex": DOMAIN,
              "apex_status": "active", "before": safe_state(before), "patch_attempts": 0, "deployment_requested": False}
    if intended(before):
        report.update({"status": "already_configured", "after": safe_state(before), "other_configuration_preserved": True})
        return report
    if not apply:
        report.update({"status": "validated_plan", "planned_patch": PATCH})
        return report
    patch_result = "acknowledged"
    try:
        client.request("PATCH", PROJECT_PATH, PATCH)
    except ConfigurationError as error:
        # A timeout can follow a successful write. Reconcile by GET only;
        # never issue another PATCH or attempt an automatic rollback.
        patch_result = str(error)
    after = client.request("GET", PROJECT_PATH)
    validate_identity(after, client.request("GET", DOMAIN_PATH))
    if not intended(after):
        raise ConfigurationError("READBACK_TARGET_NOT_CONFIRMED__" + patch_result)
    if protected_config(before) != protected_config(after):
        raise ConfigurationError("READBACK_OTHER_CONFIGURATION_CHANGED")
    report.update({"status": "configured_and_verified", "after": safe_state(after), "patch_attempts": client.patch_attempts,
                   "patch_result": patch_result, "other_configuration_preserved": True, "environment_configuration_preserved": True})
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Apply the five approved settings with at most one PATCH")
    args = parser.parse_args()
    try:
        if os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip() != ACCOUNT:
            raise ConfigurationError("ACCOUNT_IDENTITY_MISMATCH")
        token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
        if not token:
            raise ConfigurationError("TOKEN_MISSING")
        if args.apply and (os.environ.get("GITHUB_REPOSITORY") != REPOSITORY or os.environ.get("GITHUB_REF") != "refs/heads/" + BRANCH or os.environ.get("GITHUB_EVENT_NAME") != "push"):
            raise ConfigurationError("UNAPPROVED_EXECUTION_CONTEXT")
        print(json.dumps(configure(PagesClient(token), apply=args.apply), indent=2))
        return 0
    except ConfigurationError as error:
        print(json.dumps({"status": "stopped", "reason": str(error), "deployment_requested": False}))
        return 1
    except Exception:
        # Do not let an unexpected exception render request or response data.
        print(json.dumps({"status": "stopped", "reason": "UNEXPECTED_CONFIGURATION_ERROR", "deployment_requested": False}))
        return 1


if __name__ == "__main__":
    sys.exit(main())
