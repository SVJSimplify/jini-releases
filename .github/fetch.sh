#!/usr/bin/env bash
# Brings the commit that is to be built, with a key that can only read. Says nothing about it.
set -euo pipefail
to="$1" sha="$(tr -d '\r\n' < commit)"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "That is no commit"; exit 1; }
[ -n "${CODE_KEY:-}" ] || { echo "The key to the code is missing"; exit 1; }
here="$(pwd)" key="$(mktemp)"
trap 'rm -f "$key"' EXIT
printf '%s\n' "$CODE_KEY" > "$key"; chmod 600 "$key"
{
  git init -q "$to"; cd "$to"
  GIT_SSH_COMMAND="ssh -i '$key' -o IdentitiesOnly=yes -o UserKnownHostsFile='$here/.github/known_hosts'" git fetch -q --depth 1 git@github.com:SVJSimplify/JINI-fresh.git "$sha"
  git checkout -q FETCH_HEAD
  npm ci
} > /dev/null 2>&1 || { echo "Getting ready did not work"; exit 1; }
echo "Ready"
