# Pages release configuration — 2 December 2026

This separate configuration branch is an operational audit trail. Do not merge
it into `main` as part of the website release. Its workflow runs only on pushes
to `codex/configure-pages-release-20261202`; it never deploys the website.

## Reason

The native Cloudflare Git integration was publishing the repository root while
the verified GitHub Actions release publishes the prepared `dist` directory.
That competing production path can overwrite the validated release. The Pages
runtime date also predates the Node compatibility defaults used by the current
Wrangler build, causing `node:stream` / `node:events` upload failures.

## Exact permitted mutation

One bounded `PATCH /accounts/{account_id}/pages/projects/nen1090-marketing`:

```json
{
  "build_config": {
    "build_command": "npm run build",
    "destination_dir": "dist"
  },
  "source": {
    "type": "github",
    "config": {"production_deployments_enabled": false}
  },
  "deployment_configs": {
    "production": {"compatibility_date": "2026-12-02"},
    "preview": {"compatibility_date": "2026-12-02"}
  }
}
```

The script requires the known account, Pages project, GitHub owner/repository
and repository ID, production branch `main`, and an active `weldinspectpro.com`
Pages domain before writing. It refuses an unexpected build root, a missing
native-production switch, or explicit Node compatibility disable flags.

Only the existing repository secrets `CF_API_TOKEN` and `CF_ACCOUNT_ID` are
used. The script does not read or modify DNS, Email Routing or other projects.
There is no deployment call, token output, raw API response output or full
environment snapshot in logs or artifacts.

The request omits all environment values, bindings, compatibility flags and
other source/build options. Readback compares the remaining configuration in
memory and verifies the active apex again. An uncertain PATCH is reconciled
with GET only. A refusal, unsupported schema or unexpected readback stops the
workflow; there is no blind retry or automatic rollback. Re-running after a
successful change performs no PATCH.

## Validation and operational evidence

The eight standard-library tests use simulated responses only. They cover the
exact payload, identity/schema refusal before writes, idempotent no-op, dry-run,
timeout reconciliation, permission denial without retry, unrelated-config drift
and denial of unapproved endpoints. They do not prove provider acceptance.

The configuration workflow prints a restricted before/after report. Its live
result is the evidence for the actual project state. The separate production
Actions workflow remains responsible for deployment and public smoke checks.

## Official API/runtime references

- [Pages project PATCH schema](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/)
- [Generated Cloudflare Python edit parameter types](https://github.com/cloudflare/cloudflare-python/blob/main/src/cloudflare/types/pages/project_edit_params.py)
- [Node compatibility default from 4 August 2026](https://developers.cloudflare.com/changelog/post/2026-08-04-nodejs-compat-default/)
- [Workers and Pages compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/)
