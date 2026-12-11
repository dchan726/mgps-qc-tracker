---
trigger: always_on
description: Do not automatically poll or report Vercel deployment status after git push; ask first on major updates.
---

# Vercel Deployment Verification Policy

Do NOT automatically check, poll, schedule timers for, or report Vercel deployment status after `git push`.

## Default Behavior (Routine Pushes)
- After verifying locally (tests/build) and pushing to GitHub, report the commit and push result directly.
- Do NOT call Vercel MCP tools (e.g., `list_deployments`, `get_deployment`, `open_deployments`) or `vercel` CLI commands unless the user asks.
- Do NOT use `schedule` timers to wait for Vercel builds after a push.

## Major Updates Only
- Only for major updates (e.g., authentication/permission changes, environment or build config changes, database/schema migrations, or major feature rollouts), ask the user whether they want to verify the deployment on Vercel.
- Run Vercel verification tools ONLY after receiving explicit user confirmation.
