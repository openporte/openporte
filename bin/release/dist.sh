#!/usr/bin/env bash
# Build and verify the local/archival release zip (Phase 7 of
# docs/release-preparation.md). Reads the working tree filtered by
# .distignore — run this on a clean tree (see Phase 0).
#
# Usage: npm run release:dist
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# Removing the old zip file if it exists. `wp dist-archive`` will not
# techically replace it, it is updating the zip file in place.
# Which means that if the zip file contains files that were removed,
# they will remain in the zip file. So we need to remove it first.
OP_DIST_ARCHIVE="../openporte.zip"
if [ -f "${OP_DIST_ARCHIVE}" ]; then
  echo "Removing old ${OP_DIST_ARCHIVE}"
  rm -f "${OP_DIST_ARCHIVE}"
fi

wp dist-archive .

./tests/bin/check-dist.sh

sha256sum --tag "${OP_DIST_ARCHIVE}"
