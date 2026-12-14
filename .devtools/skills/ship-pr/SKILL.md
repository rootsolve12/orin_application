---
name: ship-pr
description: Ship a finished change on Orin. Use when asked to push, open a PR, merge, or "push the changes".
---

# Ship a change

1. Run `npx tsc -b`, `npx oxlint --deny-warnings`, `npx vitest run`, `npm run build`. If the change touches SQL, run `npm run test:db`.
2. Branch from `main`, commit with `type(scope): subject` plus a body that says why.
3. `git push -u origin <branch>`, then open the PR with `gh api -X POST repos/rootsolve12/Piqo/pulls`. 
4. Subscribe to PR activity. Poll `commits/<sha>/check-runs` until `web`, `database`, `android` and `Workers Builds: orin` are all `success`.
5. If the person has authorised merging, `gh api -X PUT repos/rootsolve12/Piqo/pulls/N/merge -f merge_method=merge`. Otherwise stop and say the PR is ready.
6. If the change adds a migration, apply it live with the Supabase MCP only after the merge, and add its rollback note to `docs/rollback/`.

Done means: merged, all four checks green, migration applied if there was one, and one reply saying what changed.
