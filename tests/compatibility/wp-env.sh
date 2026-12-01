#!/usr/bin/env bash
# Address only the disposable compatibility environment.
set -euo pipefail

test_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export WP_ENV_HOME="${WP_ENV_HOME:-$test_dir/.run/wp-env-home}"
exec "$test_dir/../e2e/node_modules/.bin/wp-env" --config "$test_dir/.run/wp-env.json" "$@"
