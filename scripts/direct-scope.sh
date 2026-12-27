#!/usr/bin/env bash
# Inspect every path on both sides of a rename, including unusual file names.
set -euo pipefail
git merge-base --is-ancestor "$1" "$2"
python3 - "$1" "$2" <<'PY'
import subprocess, sys
base, head = sys.argv[1:]
paths = (b'bid-manager/', b'lex-lean/', b'bigboard/', b'public-code/', b'harbormaster-forecast/', b'wind-and-tide/', b'weather-station/', b'agents/')
diff = subprocess.check_output(['git','diff','--raw','-z','--no-renames',base,head,'--'])
if not diff:
    sys.exit('Empty Alpha change')
fields = diff.rstrip(b'\0').split(b'\0')
for i in range(0,len(fields),2):
    info,path = fields[i:i+2]
    modes = info[1:].split()[:2]
    if not path.startswith(paths) or not set(modes) <= {b'000000', b'100644', b'100755'}:
        sys.exit('Outside regular Alpha files: ' + repr(path))
PY
