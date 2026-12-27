#!/usr/bin/env bash
# Tag a plugin release as <plugin>--v<version> after checking that the commit is the one CI verified.
#
# Usage: scripts/release.sh <plugin> [--push] [--skip-ci-check]
#   Without --push it is a dry run: every check runs and the tag it would create is printed.
#   --skip-ci-check is for forks without GitHub Actions; never use it for the team marketplace.
#
# Checks, in order (any failure stops the release):
#   1. clean working tree and HEAD == origin/main (the tag must point at a reviewed, merged commit)
#   2. marketplace checks pass (scripts/validate-marketplace.mjs) and `claude plugin validate` passes
#   3. plugins/<plugin>/CHANGELOG.md has an entry for the manifest version
#   4. plugins/<plugin>/evals/REPORT.md exists for this version and reports every case passed
#      (mean score >= 0.8 over at least 5 runs per case; docs/RELEASES.md)
#   5. the "validate" workflow run for HEAD on main concluded with success (gh CLI)
#   6. the dependencies' required versions are already tagged
#   7. `claude plugin tag` (validates again, checks plugin.json vs marketplace entry, refuses existing tags)
set -euo pipefail

plugin="${1:-}"
shift || true
push=false
skip_ci=false
for arg in "$@"; do
  case "$arg" in
    --push) push=true ;;
    --skip-ci-check) skip_ci=true ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done
if [[ -z "$plugin" ]]; then
  echo "usage: scripts/release.sh <plugin> [--push]" >&2
  exit 2
fi

root="$(git rev-parse --show-toplevel)"
cd "$root"
dir="plugins/$plugin"
manifest="$dir/.claude-plugin/plugin.json"
[[ -f "$manifest" ]] || { echo "no such plugin: $dir" >&2; exit 1; }

version="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version)' "$manifest")"
tag="${plugin}--v${version}"
step() { printf '\n==> %s\n' "$*"; }

step "1/7 working tree and branch"
if [[ -n "$(git status --porcelain)" ]]; then echo "working tree is not clean" >&2; exit 1; fi
git fetch --quiet origin main --tags
head="$(git rev-parse HEAD)"
if [[ "$head" != "$(git rev-parse origin/main)" ]]; then
  echo "HEAD ($head) is not origin/main; release only merged commits" >&2
  exit 1
fi
echo "HEAD = origin/main = $head"

step "2/7 marketplace and plugin validation"
node scripts/validate-marketplace.mjs
claude plugin validate "$dir"
claude plugin validate .

step "3/7 changelog entry for $version"
grep -qE "^## \[${version//./\\.}\]" "$dir/CHANGELOG.md" || { echo "CHANGELOG.md has no [$version] entry" >&2; exit 1; }
echo "found ## [$version]"

step "4/7 eval report for $version"
report="$dir/evals/REPORT.md"
[[ -f "$report" ]] || { echo "missing $report — run the evals (docs/RELEASES.md#release-a-plugin)" >&2; exit 1; }
node -e '
  const fs = require("fs");
  const [file, version] = process.argv.slice(1);
  const fm = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, "utf8"));
  if (!fm) { console.error("REPORT.md has no frontmatter"); process.exit(1); }
  const get = (k) => (new RegExp("^" + k + ":\\s*(.*)$", "m").exec(fm[1]) || [])[1];
  if (get("version") !== version) { console.error(`REPORT.md is for ${get("version")}, manifest is ${version}`); process.exit(1); }
  if (get("partial") === "true") { console.error("REPORT.md comes from a partial run"); process.exit(1); }
  if (get("passed") !== get("cases")) { console.error(`REPORT.md: ${get("passed")}/${get("cases")} cases passed`); process.exit(1); }
  const threshold = Number(get("threshold") ?? 1);
  const minRuns = Number(get("min_runs") ?? 0);
  if (!(threshold >= 0.8)) { console.error(`REPORT.md threshold ${threshold} is below the release minimum 0.8`); process.exit(1); }
  if (!(minRuns >= 5)) { console.error(`REPORT.md has ${minRuns} run(s) for some case; releases need at least 5 (--runs 5)`); process.exit(1); }
  console.log(`eval report ${get("date")}: ${get("passed")}/${get("cases")} passed (mean >= ${threshold}, >= ${minRuns} runs) on Claude Code ${get("claude_code")}`);
' "$report" "$version"

step "5/7 CI status of $head"
if $skip_ci; then
  echo "skipped (--skip-ci-check)"
else
  conclusion="$(gh run list --workflow validate.yml --branch main --commit "$head" --json conclusion,status --jq '.[0] | "\(.status)/\(.conclusion)"' 2>/dev/null || true)"
  if [[ "$conclusion" != "completed/success" ]]; then
    echo "validate.yml on $head is '${conclusion:-not found}'; wait for a green run" >&2
    exit 1
  fi
  echo "validate.yml: $conclusion"
fi

step "6/7 dependency tags"
node -e '
  const fs = require("fs");
  const { execFileSync } = require("child_process");
  const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const tags = execFileSync("git", ["tag", "--list"], { encoding: "utf8" }).split("\n");
  let missing = 0;
  for (const d of m.dependencies ?? []) {
    const name = typeof d === "string" ? d : d.name;
    const range = typeof d === "string" ? "*" : (d.version ?? "*");
    const major = /^[\^~]?(\d+)/.exec(range)?.[1];
    const ok = tags.some((t) => t.startsWith(`${name}--v`) && (!major || t.startsWith(`${name}--v${major}.`)));
    console.log(`${ok ? "ok     " : "MISSING"} ${name} ${range}`);
    if (!ok) missing++;
  }
  process.exit(missing ? 1 : 0);
' "$manifest"

step "7/7 claude plugin tag"
cd "$dir"
if $push; then
  claude plugin tag --push -m "${plugin} %s"
  # Rebuild the catalog from main so "What's new" shows the new tag and its SHA. A deployment triggered by the tag
  # push alone did not always replace the live site (same commit as the last main deployment).
  if command -v gh >/dev/null 2>&1; then
    gh workflow run pages.yml --ref main && echo "catalog rebuild requested (pages.yml on main)"
  fi
  echo
  echo "released $tag at $head"
else
  claude plugin tag --dry-run
  echo
  echo "dry run: would create $tag at $head (rerun with --push)"
fi
