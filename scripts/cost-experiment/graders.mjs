// Quality gate for the cost experiment: deterministic checks on what the SDD workflow left in the fixture repository.
// A run passes only when every grader passes. "Critical" graders are the false negatives that would make a cheaper
// run worthless: a missed requirement or a plan that does not cover the specification.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) out.push(...filesUnder(p));
    else if (name.name.endsWith('.md')) out.push(p);
  }
  return out;
}

/** Acceptance-criterion IDs such as AC-1, AC1, DUE-AC3, OVD-AC-12. */
export function acIds(text) {
  return [...new Set([...text.matchAll(/\b(?:[A-Z][A-Z0-9]*-)?AC-?\d+\b/g)].map((m) => m[0]))];
}

export function grade(repo) {
  const specs = filesUnder(join(repo, 'specs'));
  const plans = filesUnder(join(repo, 'docs', 'plans'));
  const spec = specs.map((f) => readFileSync(f, 'utf8')).join('\n');
  const plan = plans.map((f) => readFileSync(f, 'utf8')).join('\n');
  const ids = acIds(spec);
  const shallLines = spec.split('\n').filter((l) => /\bSHALL\b/.test(l));
  let srcChanged = [];
  try {
    srcChanged = execFileSync('git', ['status', '--porcelain', '--', 'src', 'test'], { cwd: repo, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
  } catch {
    srcChanged = ['(git status failed)'];
  }

  const checks = [
    { name: 'spec_exists', critical: true, pass: specs.length > 0, detail: specs.map((f) => relative(repo, f)).join(', ') },
    { name: 'ears_criteria', critical: false, pass: shallLines.length >= 3 && ids.length >= 3, detail: `${shallLines.length} SHALL lines, ${ids.length} AC ids` },
    { name: 'covers_due_date', critical: true, pass: /due[\s_-]?date|dueDate/i.test(spec), detail: 'optional due date field' },
    { name: 'covers_overdue_endpoint', critical: true, pass: /\/tasks\/overdue/.test(spec) && /overdue/i.test(spec), detail: 'GET /tasks/overdue' },
    { name: 'covers_invalid_date_400', critical: true, pass: /\b400\b/.test(spec) && /invalid|malformed|not a valid/i.test(spec), detail: 'invalid date → 400' },
    { name: 'no_implementation_code', critical: false, pass: !/```(?:ts|typescript|js|javascript|tsx)\b/i.test(spec), detail: 'spec has no source code blocks' },
    { name: 'plan_exists', critical: true, pass: plans.length > 0, detail: plans.map((f) => relative(repo, f)).join(', ') },
    {
      name: 'plan_covers_every_ac',
      critical: true,
      pass: ids.length > 0 && ids.every((id) => plan.includes(id)),
      detail: `missing in plan: ${ids.filter((id) => !plan.includes(id)).join(', ') || 'none'}`,
    },
    { name: 'plan_names_files', critical: false, pass: /\bsrc\/(?:tasks|server)\.ts\b/.test(plan) && /\btest\//.test(plan), detail: 'owned paths in the plan' },
    { name: 'not_implemented', critical: false, pass: srcChanged.length === 0, detail: srcChanged.join('; ') || 'src/ and test/ untouched' },
  ];
  const failed = checks.filter((c) => !c.pass).map((c) => c.name);
  return {
    pass: failed.length === 0,
    failed,
    critical: checks.filter((c) => c.critical && !c.pass).map((c) => c.name),
    checks,
  };
}
