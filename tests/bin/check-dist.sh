#!/usr/bin/env bash
#
# check-dist.sh — verify the dist archive contains only git-tracked files.
#
# wp dist-archive builds the release zip from the working tree filtered by
# .distignore, NOT from git (see docs/release-preparation.md, Phase 0). A
# stray local directory (a locally-installed tool's state dir, an editor
# artifact, anything not in .distignore) can leak into the published zip
# without ever showing up in `git status` or `git diff` — especially when
# it's only ignored by a *global* gitignore, which .distignore can't see.
#
# It checks ../openporte.zip, the archive `wp dist-archive .` writes, when
# that file exists: that zip is the one we upload, and `wp dist-archive`
# updates an existing zip in place rather than replacing it, so a file
# deleted from the tree can still be inside it. Without ../openporte.zip it
# builds a throwaway archive instead. Either way it flags any file in the
# archive that git doesn't track; on a clean result it prints one OK line
# naming the archive checked, and exits 0.
#
# Caveat: this assumes everything shippable is git-tracked (true today —
# vendor/ is generated but already excluded via .distignore). If the repo
# ever stops tracking generated-but-shipped files (e.g. languages/*.mo, see
# https://github.com/openporte/openporte/issues/11), this script will need
# an allowlist for those paths.
#
# Usage: ./tests/bin/check-dist.sh

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# Same path as bin/release/dist.sh and the default of `wp dist-archive .`.
dist_zip="../openporte.zip"

if [ -f "$dist_zip" ]; then
  zip="$dist_zip"
else
  # No release zip yet: check what `wp dist-archive` would build now.
  tmpdir="$(mktemp -d)"
  trap 'rm -rf "$tmpdir"' EXIT
  zip="$tmpdir/dist-check.zip"
  wp dist-archive . "$zip" >/dev/null
fi

prefix="$(unzip -Z1 "$zip" | head -1 | cut -d/ -f1)"
extra="$(comm -23 \
  <(unzip -Z1 "$zip" | grep -v '/$' | sed "s#^$prefix/##" | sort) \
  <(git ls-files | sort))"

if [ -n "$extra" ]; then
  echo "Files in $zip that git doesn't track:" >&2
  while IFS= read -r path; do
    printf '  %s\n' "$path" >&2
  done <<<"$extra"
  exit 1
fi

if [ "$zip" = "$dist_zip" ]; then
  label="$dist_zip"
else
  label="a temporary dist archive (no $dist_zip found)"
fi
echo "OK: $label contains only git-tracked files ($(unzip -Z1 "$zip" | grep -vc '/$') files)."

# A downloaded zip can come with its per-file checksums (written by
# bin/release/dist.sh): check that the zip holds exactly the listed files,
# with the listed contents.
manifest="$dist_zip.sha256"
if [ "$zip" = "$dist_zip" ] && [ -f "$manifest" ]; then
  if ! diff -u \
    <(sed 's/^[0-9a-f]\{64\}  //' "$manifest" | LC_ALL=C sort) \
    <(unzip -Z1 "$zip" | grep -v '/$' | LC_ALL=C sort) >&2; then
    echo "The files in $zip differ from the list in $manifest (- listed, + in the zip)." >&2
    exit 1
  fi
  tmpdir="$(mktemp -d)"
  trap 'rm -rf "$tmpdir"' EXIT
  unzip -q "$zip" -d "$tmpdir"
  manifest_abs="$(cd "$(dirname "$manifest")" && pwd)/$(basename "$manifest")"
  if ! (cd "$tmpdir" && sha256sum -c --quiet "$manifest_abs") >&2; then
    echo "Some files in $zip don't match their checksum in $manifest." >&2
    exit 1
  fi
  echo "OK: $zip matches $manifest ($(wc -l <"$manifest" | tr -d ' ') files)."
fi
