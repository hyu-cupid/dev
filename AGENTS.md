# Repository workflow

- Canonical GitHub repository: `https://github.com/hyu-cupid/devapp`.
- The user explicitly authorized direct commits and pushes to `main` for the current work and every future completed feature. Use `main`, not a feature branch, for these changes. Do not request separate conversational permission for routine commits or pushes.
- Before editing, inspect the working tree and read GitHub `main` with the connector or an authenticated `git fetch origin main`. Preserve other contributors' work and integrate remote changes safely. Never force-push or rewrite shared history to bypass a conflict.
- Complete and validate each coherent feature or fix, stage only its related files, commit with a descriptive message, and push `main` to `origin/main`. Verify the remote commit afterward. Do not combine unrelated unfinished work into the same commit.
- Prefer the connected GitHub tools when sufficient. If shell Git has no GitHub credentials, publish through the Git Data API: create a tree based on the latest remote tree, create a descriptive feature commit with the latest remote head as parent, and fast-forward `main` using `expected_sha` and `force=false`. Verify both the remote head and the uploaded file tree. Do not ask for pasted access tokens. The separate Sites source repository may have different commit IDs for the same file tree.
- `client/` is the canonical React Native + Expo web/Android/iOS source. The sibling `eight-mobile/` is a Windows build mirror. Keep current UI and API behavior unless the user requests a change.
- Do not commit credentials, populated environment files, actual user databases or session records, signing keys, dependencies, or generated submission archives. Empty `.env.example` files are allowed.
- The existing Sites source repository and production deployment are separate from GitHub. Preserve the Site ID, database bindings and public audience; use the Sites workflow when publication is required.
- Report the pushed commit and validation. If authentication or repository permissions block a push, state the exact blocker and keep the completed local changes intact.
