"""Configuration scope/identity checks; no credentials or network requests."""
import copy
import importlib.util
from pathlib import Path
import unittest


spec = importlib.util.spec_from_file_location("pages_config", Path(__file__).parents[1] / "scripts/configure_pages_release.py")
config = importlib.util.module_from_spec(spec)
spec.loader.exec_module(config)


def project():
    return {"id": "fixture-project", "name": config.PROJECT, "subdomain": config.PROJECT + ".pages.dev",
            "production_branch": "main", "domains": [config.DOMAIN, "www." + config.DOMAIN],
            "build_config": {"build_command": None, "destination_dir": "", "root_dir": "/", "build_caching": True, "web_analytics_token": "fixture-do-not-log"},
            "source": {"type": "github", "config": {"owner": "CoenWessselink", "owner_id": "246712456", "repo_name": "NEN1090-marketing", "repo_id": "1156612990", "production_branch": "main", "production_deployments_enabled": True, "deployments_enabled": True, "preview_deployment_setting": "all", "preview_branch_includes": ["*"], "pr_comments_enabled": True}},
            "deployment_configs": {"production": {"env_vars": {"SECRET_FIXTURE": {"type": "secret_text", "value": "never-log-this-fixture"}}}, "preview": {"compatibility_date": "2026-01-01"}}}


class FakeClient:
    def __init__(self, current=None, *, patch_error=False, drift=False, reject=False):
        self.project = current or project()
        self.patch_error, self.drift, self.reject = patch_error, drift, reject
        self.patch_attempts = 0
        self.operations = []
        self.domain = {"name": config.DOMAIN, "status": "active"}

    def request(self, method, path, body=None):
        self.operations.append((method, path, copy.deepcopy(body)))
        if method == "PATCH":
            self.patch_attempts += 1
            if self.reject:
                raise config.ConfigurationError("API_HTTP_403")
            self.project["build_config"].update(body["build_config"])
            self.project["source"]["config"].update(body["source"]["config"])
            for environment, values in body["deployment_configs"].items():
                self.project["deployment_configs"][environment].update(values)
            if self.drift:
                self.project["deployment_configs"]["preview"]["compatibility_flags"] = ["unexpected-change"]
            if self.patch_error:
                raise config.ConfigurationError("API_REQUEST_UNCONFIRMED")
        return copy.deepcopy(self.domain if path == config.DOMAIN_PATH else self.project)


class PagesConfigurationTests(unittest.TestCase):
    def test_exact_minimal_patch_and_private_configuration_preserved(self):
        client = FakeClient()
        result = config.configure(client, apply=True)
        self.assertEqual(result["status"], "configured_and_verified")
        patches = [body for method, path, body in client.operations if method == "PATCH"]
        self.assertEqual(patches, [config.PATCH])
        self.assertEqual(set(patches[0]), {"build_config", "source", "deployment_configs"})
        self.assertEqual(set(patches[0]["source"]["config"]), {"production_deployments_enabled"})
        for environment, values in patches[0]["deployment_configs"].items():
            self.assertEqual(values, {"compatibility_date": "2026-12-02"})
        self.assertNotIn("fixture-do-not-log", str(result))
        self.assertNotIn("never-log-this-fixture", str(result))
        self.assertTrue(result["other_configuration_preserved"])
        self.assertTrue(result["environment_configuration_preserved"])

    def test_already_configured_is_a_no_op(self):
        client = FakeClient()
        config.configure(client, apply=True)
        client.operations.clear()
        self.assertEqual(config.configure(client, apply=True)["status"], "already_configured")
        self.assertTrue(all(method == "GET" for method, path, body in client.operations))

    def test_plan_never_writes(self):
        client = FakeClient()
        self.assertEqual(config.configure(client)["status"], "validated_plan")
        self.assertEqual(client.patch_attempts, 0)

    def test_identity_and_unsupported_schema_fail_before_any_write(self):
        for change in (lambda p: p.update(name="another-project"), lambda p: p.update(production_branch="other"),
                       lambda p: p["source"]["config"].update(repo_name="CWS"), lambda p: p["source"]["config"].pop("production_deployments_enabled"),
                       lambda p: p["build_config"].update(root_dir="another-app"),
                       lambda p: p["deployment_configs"]["production"].update(compatibility_flags=["no_nodejs_compat"])):
            with self.subTest(change=change):
                current = project()
                change(current)
                client = FakeClient(current)
                with self.assertRaises(config.ConfigurationError):
                    config.configure(client, apply=True)
                self.assertEqual(client.patch_attempts, 0)
        client = FakeClient()
        client.domain["status"] = "pending"
        with self.assertRaises(config.ConfigurationError):
            config.configure(client, apply=True)
        self.assertEqual(client.patch_attempts, 0)

    def test_uncertain_patch_is_reconciled_without_retry(self):
        client = FakeClient(patch_error=True)
        result = config.configure(client, apply=True)
        self.assertEqual(result["status"], "configured_and_verified")
        self.assertEqual(client.patch_attempts, 1)

    def test_denial_is_not_retried_or_bypassed(self):
        client = FakeClient(reject=True)
        with self.assertRaisesRegex(config.ConfigurationError, "READBACK_TARGET_NOT_CONFIRMED"):
            config.configure(client, apply=True)
        self.assertEqual(client.patch_attempts, 1)

    def test_unrelated_configuration_change_stops_without_another_write(self):
        client = FakeClient(drift=True)
        with self.assertRaisesRegex(config.ConfigurationError, "READBACK_OTHER_CONFIGURATION_CHANGED"):
            config.configure(client, apply=True)
        self.assertEqual(client.patch_attempts, 1)

    def test_live_client_enforces_allowed_operations_before_network(self):
        client = config.PagesClient("fixture-unused")
        for method, path, body in (("POST", config.PROJECT_PATH + "/deployments", {}), ("GET", "zones/fixture/dns_records", None), ("PATCH", config.PROJECT_PATH, {"deployment_configs": {}})):
            with self.subTest(method=method, path=path):
                with self.assertRaises(config.ConfigurationError):
                    client.request(method, path, body)
        self.assertEqual(client.patch_attempts, 0)


if __name__ == "__main__":
    unittest.main()
