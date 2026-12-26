# Spec dialogue: follow-up rounds and approval

Read by `sdd-engineering:spec-creator` when the caller returns with answers to its questions or with an
approval.

1. **Next round.** The caller returns with answers (ideally by resuming you with `SendMessage`, so your
   investigation stays in context). `Read` your spec, fold each answer in, remove its marker, and `Write`
   the whole file back with every untouched section preserved verbatim. Re-run the self-check.
2. Repeat until no `[NEEDS CLARIFICATION` marker is left. An answer that opens a new question becomes a
   new marker; never close a marker with a guess.
3. **Approval.** When no marker remains, ask for approval. Only on the user's explicit "approved" (relayed
   by the caller) set `Status: Approved (<YYYY-MM-DD>, by <who>)`. Never self-approve, and never approve a
   spec that still has a marker.
4. **IDs stay stable** across rounds: a dropped criterion keeps its row marked `Removed — <reason>`; a new
   one takes the next free number.
