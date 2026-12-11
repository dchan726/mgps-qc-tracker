---
trigger: always_on
description: Strictly prohibit reading, printing, or accessing .env files and secrets.
---

# Environment & Secrets Privacy Rule

NEVER read, search, print, modify, or inspect real environment or credential files under any circumstances.

## Restricted Files
- `.env`
- `.env.local`
- `.env.*` (except `.env.example`)
- Any key/credential files (`*.pem`, `*.key`, `*serviceAccount*.json`, `secrets/*`)

## Prohibited Actions
1. **No File Tools**: Never call `read_file`, `edit_file`, or `write_file` on any restricted file.
2. **No Shell Inspection**: Never run terminal commands that display, search, copy, or parse restricted files or live environment secrets (e.g., `Get-Content .env`, `cat .env`, `type .env`, `Select-String`, `Get-ChildItem Env:`, `printenv`, `env`).
3. **No Secret Logging**: Never insert debug code that logs `import.meta.env`, `process.env`, or API keys to console, logs, or test output.

## Permitted Workflow
- To check expected environment variable names, read only `.env.example` or source code references (e.g., `src/services/firebase.ts`).
- When a new environment variable is needed, update `.env.example` with a blank placeholder and instruct the user to fill in the real value in their local `.env` / `.env.local` manually.
- If a task seems to require knowing whether a secret is set or valid, stop and ask the user directly instead of inspecting the file.
