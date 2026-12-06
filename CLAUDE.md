# Diliveri — Claude Code
`AGENTS.md` is the shared playbook (stack, commands, code map, architecture, visual rules, patch protocol). Read it first; everything there applies here.
Work plan lives in `docs/phases/P01..P05.md`; open the one marked `Status: TODO` whose `Needs:` are all DONE.

## Executor rules (Claude Code)
- Work on `main`; push with `git push origin HEAD:main`. Never create `claude/*` branches. Don't ask for confirmation unless blocked.
- Before commit: `npm run lint && npm test && npm run build` must pass. Never skip/quarantine a test to get green — fix it, or (for a phase-owned known-red file) keep it listed in `tools/test-skip.txt` with a reason.
- Respect each phase's `Touches:` list; log anything outside it in the phase `## Log`.
- Finish each phase: set `Status: DONE`, fill `## Log` (what worked, what is not matching the references), update `docs/STATE.md`, commit, push, then report to the owner in Vietnamese: Đã làm · Link game · Cậu cần làm · next phase.
- Owner preferences: Vietnamese, short, tables for comparisons; small things are done, not proposed; ask only when truly blocked and give a default.
- Reference images in `docs/ref/` are the visual contract; judge your renders against them side by side, never assume a match.
- GitHub: use `gh api` (REST). Live game: https://harieedawwn.github.io/diliveri/
