#!/usr/bin/env bash
# Prints the commit that is live now, or that of master when the site does not say.
set -euo pipefail
live=$(curl -fsS --max-time 20 --retry 2 https://otterquiz.vercel.app/version | grep -oE '^[0-9a-f]{40}' || true)
if [ -n "$live" ] && git fetch --quiet --depth=1 origin "$live"; then
  echo "$live"
else
  git fetch --quiet --depth=1 origin master
  git rev-parse FETCH_HEAD
fi
