#!/usr/bin/env bash
# For the test machines of GitHub. Now and then the download hangs, so it gets a second try.
set -euo pipefail
timeout 180 npx playwright install --with-deps "$1" && exit
# What hung may still hold the lock of the package manager, and then the second try fails at once.
sudo pkill -x apt-get || true
sudo pkill -x dpkg || true
sleep 3
sudo dpkg --configure -a
npx playwright install --with-deps "$1"
