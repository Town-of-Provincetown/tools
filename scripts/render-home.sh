#!/usr/bin/env bash
# Render the same static document one directory higher. Keep fragment links
# local to this page and leave all external service destinations unchanged.
set -euo pipefail
sed -e 's|href="styles.css"|href="public-code/styles.css"|g' \
    -e 's|src="assets/|src="public-code/assets/|g' \
    -e 's|href="../harbor-tools.html"|href="harbor-tools.html"|g'
