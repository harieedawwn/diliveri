# AGENTS.md
All AIs: read `CLAUDE.md` (stack, commands, code map, rules) and `docs/spec/runner.md` (game spec). They apply to every agent.
AIs without GitHub access can still use the patch protocol: `npm run patch:base` at start, `npm run patch:make -- <name>` at the end, owner uploads the zip to `patches/` (workflow `apply-patch.yml` applies, tests and deploys it).
