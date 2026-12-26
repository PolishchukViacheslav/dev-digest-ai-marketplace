# Planning for multi-agent execution

Read by `sdd-engineering:implementation-planner` when the plan will be executed by several implementers in
parallel on one branch (`sdd-engineering:run-plan` dispatches one `sdd-engineering:implementer` per task of a
parallel phase).

- **Contracts first.** New or changed shared shapes, API shapes and ports are the earliest tasks, so the
  parallel strands build against a fixed contract.
- **Phases of concurrent tasks.** Mark each phase `runs: parallel: T2 ∥ T3` or `runs: sequential`.
- **Owned paths never overlap between tasks that can run at the same time.** If two tasks must touch the
  same file, make one depend on the other. Generated files, lockfiles and formatter runs over wide globs are
  owned by exactly one task or by none.
- **Execution brief.** Add this section to the plan, after `AC coverage`:

  ```markdown
  ## Execution brief (multi-agent only)
  Parallel implementers share one working tree and follow the hard rules of `sdd-engineering:implementer`
  (Owned paths only, no git writes). Add here only what this plan needs beyond those rules:
  - <e.g. "T2 and T3 both read the contract from T1 and must not edit it"; files no task may format>
  ```

- **Red flag to add to the plan's checklist:** `- [ ] Concurrent tasks have non-overlapping Owned paths;
  the execution brief is present`.
