# OpenPorte compatibility checks

The [OpenPorte compatibility workflow](../../.github/workflows/compatibility.yml)
uses Docker-backed wp-env and Chromium. It checks an admin settings save and
reload, then exercises the installed Contact Form 7 plugin with a solved
submission and a submission without proof. The disposable fixture suppresses
mail delivery and storage.

On pull requests, OpenPorte unit tests and OpenPorte stable WordPress are the
two checks to require in the branch ruleset once they have passed on GitHub.
The pre-release advisory job reports its own outcome. If WordPress.org
publishes a new final release, the daily workflow exercises that version as
stable as well as the latest patch of the series declared in `readme.txt`.

GitHub schedules have two behaviours the monitoring below depends on:

- In a public repository, GitHub disables scheduled workflows after 60 days
  without repository activity. Re-enable the workflow under **Actions →
  OpenPorte compatibility**.
- Failure notifications for scheduled runs go only to the user who last
  changed the `cron` line or re-enabled the workflow, not to every maintainer.

## Manual runs and evidence

Use **Actions → OpenPorte compatibility → Run workflow** on `main`. Choose
`published` to test the WordPress.org package or `main` to test the checkout.
Use the optional exact WordPress and Contact Form 7 versions to reproduce a
specific run. A WordPress override runs that target alone.

The resolver reads the [WordPress release archive](https://wordpress.org/download/releases/)
and WordPress.org plugin metadata. Pre-release discovery accepts published,
versioned beta and RC ZIPs. A package that cannot be discovered, downloaded,
activated or verified is a setup failure. Successful provisioning records
the installed versions and OpenPorte source in the job summary. Use the
summary and the individual browser outcomes when writing the release
acceptance record. On failure, inspect the browser step and the diagnostics
artifact containing available WordPress logs and Playwright traces.

For **Monitor OpenPorte Compatibility**, use daily scheduled runs of the
`compatibility.yml` workflow on `main` as evidence. Report new stable
failures as urgent, report pre-release-only failures for maintainer
assessment, and identify setup failures separately. Report recoveries and
alert if no scheduled run has appeared within 36 hours of the last one.
Include the run link and available installed versions. A run reporting
no eligible pre-release has skipped that coverage. Verify the monitoring
schedule can read Actions job results before applying this policy.

## Run on a disposable local site

Use Node.js 24 and Docker with Compose. This environment uses a separate
wp-env config and port 8888. Stop any site already using that port first.

```sh
npm --prefix tests/e2e ci
npm --prefix tests/e2e exec --no -- playwright install chromium
node --test tests/compatibility/versions.test.mjs

OP_TARGET="$(node -p 'JSON.stringify({ ...require("./tests/compatibility/versions.json"), source: "checkout" })')" \
  node tests/compatibility/provision.mjs

WP_CLI_CMD='bash tests/compatibility/wp-env.sh run cli -- wp' \
  npm --prefix tests/e2e run test:compatibility

bash tests/compatibility/wp-env.sh logs --watch=false
bash tests/compatibility/wp-env.sh destroy
```

Destroy the disposable site before provisioning another target.
