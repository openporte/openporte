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
  rm -i "${OP_DIST_ARCHIVE}"
fi

# The previous build's checksum list would fail check-dist.sh against the
# new zip; it is written again below.
rm -f "${OP_DIST_ARCHIVE}.sha256"

wp dist-archive .

./tests/bin/check-dist.sh

# The zip's own SHA-256 changes on every build (it stores each file's
# timestamp), so record a checksum per file instead. Hash what the zip
# holds, not the working tree: that is what ships, with .distignore applied
# by wp dist-archive itself. Paths keep the zip's `openporte/` prefix, so
# `unzip openporte.zip && sha256sum -c openporte.zip.sha256` verifies a copy.
OP_DIST_MANIFEST="${OP_DIST_ARCHIVE}.sha256"
manifest_dir="$(mktemp -d)"
trap 'rm -rf "$manifest_dir"' EXIT
unzip -q "${OP_DIST_ARCHIVE}" -d "$manifest_dir"
(
  cd "$manifest_dir"
  find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum
) | sed 's#  \./#  #' >"${OP_DIST_MANIFEST}"
echo "Wrote ${OP_DIST_MANIFEST} ($(wc -l <"${OP_DIST_MANIFEST}" | tr -d ' ') files)"
