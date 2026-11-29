#!/usr/bin/env sh
set -eu
if [ ! -f 'api/[...path].js' ]; then
  echo 'Run this script from the project root after extracting the NEXUS patch.' >&2
  exit 1
fi
for file in api/*.js; do
  [ -f "$file" ] || continue
  [ "$file" = 'api/[...path].js' ] && continue
  rm -f -- "$file"
done
echo 'NEXUS API migration applied: api/[...path].js is the only root-level API function.'
