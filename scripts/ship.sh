#!/usr/bin/env bash
# "push เลย", the GitHub way: puts a tag on this commit; .github/workflows/ship.yml checks it there and moves main
# when all of it passes. The Mac may be turned off once this ends. By hand: scripts/ship.sh [commit]
# The old way (git push origin <branch>:main, checked here by .githooks/pre-push) stays for when GitHub is down and
# for a commit that changes .github/workflows.
set -euo pipefail
C="$(git rev-parse --verify "${1:-HEAD}^{commit}")"
git fetch -q origin main
git merge-base --is-ancestor "$C" origin/main && { echo "ship: main has this commit already."; exit 0; }
if ! git diff --quiet "origin/main...$C" -- .github/workflows; then
  echo "ship: this changes .github/workflows; GitHub lets no workflow push that. Push it from here: git push origin $C:main" >&2
  exit 1
fi
TAG="ship/$(date +%Y%m%d-%H%M)-$(git rev-parse --short "$C")"
git push origin "$C:refs/tags/$TAG"
echo "ship: $TAG is with GitHub. https://github.com/pheerapatpisitdev/advisortoolapp/actions/workflows/ship.yml"
