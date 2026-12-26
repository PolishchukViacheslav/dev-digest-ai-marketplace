## What and why

<!-- Which plugin(s) change and what a user will notice. -->

## Checklist

- [ ] One purpose per pull request; the title names the plugin(s) and the change.
- [ ] Version bumped in `plugin.json` and a CHANGELOG entry added for every plugin I changed.
- [ ] README, COMPATIBILITY and `metadata.permissions` match the new behaviour; new permissions are explained below.
- [ ] Eval cases added or updated; smoke and negative cases pass locally (scores below).
- [ ] `npm run validate`, `claude plugin validate`, `npm run build:index` pass.
- [ ] No secrets, absolute paths, personal data, product-specific paths, or files outside the plugin.
- [ ] Dependencies referenced by namespace; `docs/DEPENDENCY-GRAPH.md` updated if dependencies changed.
- [ ] Everything is in English.

## Eval results

<!-- Paste the `claude plugin eval` summary for the cases you ran. -->

## Permission changes

<!-- "None", or each new file / shell / network / secret permission and why it is needed. -->
