#!/bin/sh
# Fails if two js/*.js files declare the same top-level function/const/let (they share one global scope).
cd "$(dirname "$0")/../js" || exit 1
d=$(grep -hoE "^(async )?function [A-Za-z_\$][A-Za-z0-9_\$]*|^(const|let) [A-Za-z_\$][A-Za-z0-9_\$]*" *.js | awk '{print $NF}' | sort | uniq -d)
if [ -n "$d" ]; then echo "Duplicate top-level names:"; echo "$d"; exit 1; fi
echo "No duplicate top-level names."
