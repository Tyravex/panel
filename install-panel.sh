#!/bin/sh
set -eu
task_directory=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$task_directory"
exec node scripts/installation/configurator/start.cjs --open
