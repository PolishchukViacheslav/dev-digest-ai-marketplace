// Minimal SemVer: parse, compare and range checks (^, ~, x-ranges, comparators, hyphen, ||).
// Enough to tell whether a dependency range accepts the version in the marketplace.

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const PARTIAL = /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

export function parseVersion(value) {
  const match = VERSION.exec(String(value).trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ? match[4].split('.') : [],
  };
}

export function isValidVersion(value) {
  return parseVersion(value) !== null;
}

function comparePre(a, b) {
  if (!a.length && !b.length) return 0;
  if (!a.length) return 1;
  if (!b.length) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]);
    const bn = /^\d+$/.test(b[i]);
    if (an && bn) {
      const diff = Number(a[i]) - Number(b[i]);
      if (diff) return Math.sign(diff);
    } else if (an !== bn) {
      return an ? -1 : 1;
    } else if (a[i] !== b[i]) {
      return a[i] < b[i] ? -1 : 1;
    }
  }
  return 0;
}

function compareParsed(a, b) {
  return Math.sign(a.major - b.major) || Math.sign(a.minor - b.minor) || Math.sign(a.patch - b.patch) ||
    comparePre(a.pre, b.pre);
}

/** -1, 0 or 1; unparseable versions sort last. */
export function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;
  return compareParsed(pa, pb);
}

function partial(text) {
  const match = PARTIAL.exec(text);
  if (!match) return null;
  const num = (part) => (part === undefined || /[xX*]/.test(part) ? null : Number(part));
  const major = num(match[1]);
  const minor = major === null ? null : num(match[2]);
  const patch = minor === null ? null : num(match[3]);
  return { major, minor, patch, pre: match[4] ? match[4].split('.') : [] };
}

const v = (major, minor, patch, pre = []) => ({ major, minor, patch, pre });

/** One range token as a list of [operator, version] comparators, or null when it cannot be parsed. */
function comparators(token) {
  const match = /^(\^|~>?|>=|<=|>|<|=)?\s*(.+)$/.exec(token);
  if (!match) return null;
  const op = match[1] ?? '';
  const p = partial(match[2]);
  if (!p) return null;
  const { major, minor, patch, pre } = p;
  if (major === null) return op === '<' || op === '>' ? [['<', v(0, 0, 0)]] : [];
  const lower = v(major, minor ?? 0, patch ?? 0, pre);
  switch (op) {
    case '^': {
      let upper;
      if (major > 0 || minor === null) upper = v(major + 1, 0, 0);
      else if (minor > 0 || patch === null) upper = v(0, minor + 1, 0);
      else upper = v(0, 0, patch + 1);
      return [['>=', lower], ['<', upper]];
    }
    case '~':
    case '~>':
      return [['>=', lower], ['<', minor === null ? v(major + 1, 0, 0) : v(major, minor + 1, 0)]];
    case '>=':
      return [['>=', lower]];
    case '<':
      return [['<', lower]];
    case '>':
      if (minor === null) return [['>=', v(major + 1, 0, 0)]];
      if (patch === null) return [['>=', v(major, minor + 1, 0)]];
      return [['>', lower]];
    case '<=':
      if (minor === null) return [['<', v(major + 1, 0, 0)]];
      if (patch === null) return [['<', v(major, minor + 1, 0)]];
      return [['<=', lower]];
    default:
      if (minor === null) return [['>=', lower], ['<', v(major + 1, 0, 0)]];
      if (patch === null) return [['>=', lower], ['<', v(major, minor + 1, 0)]];
      return [['=', lower]];
  }
}

function test(version, [op, bound]) {
  const diff = compareParsed(version, bound);
  switch (op) {
    case '>=': return diff >= 0;
    case '>': return diff > 0;
    case '<=': return diff <= 0;
    case '<': return diff < 0;
    default: return diff === 0;
  }
}

/**
 * true / false when the range can be evaluated, null when the version or range is not understood.
 * A pre-release version only matches a comparator set that names a pre-release of the same x.y.z.
 */
export function satisfies(version, range) {
  const parsed = parseVersion(version);
  if (!parsed) return null;
  const text = String(range ?? '').trim();
  if (text === '' || text === '*' || text.toLowerCase() === 'latest') return parsed.pre.length === 0;
  let understood = false;
  for (const alternative of text.split('||')) {
    const hyphen = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(alternative);
    const tokens = hyphen ? [`>=${hyphen[1]}`, `<=${hyphen[2]}`]
      : alternative.trim().replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, '$1').split(/\s+/).filter(Boolean);
    const set = [];
    let valid = true;
    for (const token of tokens) {
      const parts = comparators(token);
      if (!parts) { valid = false; break; }
      set.push(...parts);
    }
    if (!valid) continue;
    understood = true;
    if (parsed.pre.length && !set.some(([, bound]) => bound.pre.length && bound.major === parsed.major &&
        bound.minor === parsed.minor && bound.patch === parsed.patch)) continue;
    if (set.every((comparator) => test(parsed, comparator))) return true;
  }
  return understood ? false : null;
}
