#!/usr/bin/env bash
# Move a consumer project from the latest channel to the stable channel (the last verified release).
# Claude Code has no `plugin rollback` command; this runs the documented commands from docs/RELEASES.md and
# prints each one before running it. Run it from the consumer repository's root.
#
# Usage: rollback.sh [--plugin sdd-engineering] [--scope project] [--keep-latest] [--to-latest] [--dry-run]
#   --to-latest   the reverse move, once the fix is released and verified
#   --keep-latest keep the latest marketplace registered (only the plugin moves)
set -euo pipefail

plugin="sdd-engineering"
scope="project"
repo="PolishchukViacheslav/dev-digest-ai-marketplace"
latest="dev-digest-ai-marketplace"
stable="dev-digest-ai-marketplace-stable"
keep_latest=false
to_latest=false
dry_run=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --plugin) plugin="$2"; shift 2 ;;
    --scope) scope="$2"; shift 2 ;;
    --keep-latest) keep_latest=true; shift ;;
    --to-latest) to_latest=true; shift ;;
    --dry-run) dry_run=true; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

run() {
  printf '\n$ %s\n' "$*"
  $dry_run || "$@"
}

if $to_latest; then
  from="$stable"; to="$latest"; to_source="$repo"
else
  from="$latest"; to="$stable"; to_source="${repo}#stable"
fi

echo "Moving ${plugin} from ${from} to ${to} (scope: ${scope})"
# Plugin data lives in <config dir>/plugins/data/<plugin>-<marketplace>; `claude plugin list --json` reports no size,
# so measure the folder itself and say "none" when it does not exist.
echo "Plugin data before:"
data_dir="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/data"
$dry_run || claude plugin list --json 2>/dev/null | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    try { for (const p of JSON.parse(s)) console.log(`${p.id ?? p.name} ${p.version ?? "?"}`); }
    catch { console.error("  (could not parse claude plugin list --json)"); }
  });' | while read -r id ver; do
    dir="$data_dir/${id/@/-}"
    if [[ -d "$dir" ]]; then size="$(du -sh "$dir" | cut -f1)"; else size="none"; fi
    echo "  $id  $ver  data: $size"
  done || true

# 1. Leave the current channel; --prune also removes dependencies that were auto-installed for the plugin,
#    so the same plugin names from the two catalogs never collide in one namespace.
run claude plugin uninstall "${plugin}@${from}" --scope "$scope" --prune -y

# 2. Optionally unregister the channel we leave.
if ! $keep_latest || $to_latest; then
  run claude plugin marketplace remove "$from" --scope "$scope" || true
fi

# 3. Register the target channel (no-op when it is already registered) and install from it.
run claude plugin marketplace add "$to_source" --scope "$scope"
run claude plugin marketplace update "$to"
run claude plugin install "${plugin}@${to}" --scope "$scope"

# 4. What is installed now. Expect the plugin and its dependencies from ${to}, no dependency errors.
run claude plugin list --json

cat <<EOF

Next:
  1. In an open session run /reload-plugins (or start a new session) so it loads the files of ${to}.
  2. Smoke eval on the installed copies (from a checkout of the marketplace repository):
       node scripts/run-evals.mjs --installed ${plugin}@${to} --project "$(pwd)" --tag smoke --runs 1 --allow-tools Write
  3. Record the output in the rollback log (docs/ROLLBACK-REHEARSAL.md in the marketplace repository).
EOF
