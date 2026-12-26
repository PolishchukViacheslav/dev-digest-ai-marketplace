// Read-only git queries. Every helper returns null / empty when git, the repository or the history is missing.
import { execFileSync } from 'node:child_process';

function git(root, args) {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 16 * 1024 * 1024,
    }).trim();
  } catch {
    return null;
  }
}

function commitLine(output) {
  if (!output) return null;
  const [sha, date] = output.split('|');
  return sha && /^[0-9a-f]{7,64}$/.test(sha) ? { sha, date: date || null } : null;
}

/** HEAD commit of the repository. */
export function headCommit(root) {
  return commitLine(git(root, ['log', '-1', '--format=%H|%cI']));
}

/** Last commit that touched `relPath` (repository-relative). */
export function lastCommitFor(root, relPath) {
  return commitLine(git(root, ['log', '-1', '--format=%H|%cI', '--', relPath]));
}

/** Map of tag name → { sha (peeled commit), date }. */
export function listTags(root) {
  const tags = new Map();
  const output = git(root, [
    'for-each-ref', 'refs/tags',
    '--format=%(refname:short)|%(objectname)|%(*objectname)|%(creatordate:iso-strict)',
  ]);
  if (!output) return tags;
  for (const line of output.split('\n')) {
    const [name, object, peeled, date] = line.split('|');
    if (!name) continue;
    tags.set(name, { sha: peeled || object || null, date: date || null });
  }
  return tags;
}

/** "https://github.com/<owner>/<repo>" from the origin remote, or null. */
export function originUrl(root) {
  const url = git(root, ['remote', 'get-url', 'origin']);
  if (!url) return null;
  const match = /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  return match ? `https://github.com/${match[1]}/${match[2]}` : null;
}
