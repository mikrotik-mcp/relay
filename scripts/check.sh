#!/bin/sh
set -eu
# Bound output even if a queue dependency fails during startup.
ulimit -f 2048
exec bun scripts/compat.ts
