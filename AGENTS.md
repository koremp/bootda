<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Pull request workflow

Create a topic branch from `origin/main` for each change. Use Git Flow naming for new work branches:

- `feature/<short-description>` for features and routine changes.
- `release/<version>` for release preparation.
- `hotfix/<short-description>` for urgent production fixes.

Commit and push only to the topic branch, then open a pull request targeting `main`.

Codex may merge a specific pull request when the repository owner explicitly asks for that merge, the current changes have been reviewed, and all required checks have passed. Otherwise, leave the pull request open for the repository owner to merge.

Never push or force-push to `main`, enable auto-merge, or deploy directly to production.

## Extension versioning

Whenever modifying the Chrome extension, increment `extension/manifest.json`'s version for each completed change and record the change in `docs/extension-release-notes.md`. Use a patch increment for fixes unless a larger version increment is warranted.
