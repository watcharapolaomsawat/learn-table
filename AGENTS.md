# Workspace Rules — Learn Table

## Mandatory GitHub Sync After Every Code Edit

1. **Always push the latest code to GitHub (`watcharapolaomsawat/learn-table`, branch `main`) after every code modification** before concluding a task.
2. Before pushing, run `npm.cmd run build` (and relevant tests) to confirm the production build passes cleanly.
3. Because `git` is not installed in `PATH` on this machine, push updates via the GitHub REST API (or `git` if installed later) using the Personal Access Token stored locally in `github.md`.
4. **Security:** NEVER upload or commit `github.md`, `firebase.md`, `node_modules/`, or `dist/` to GitHub.
5. Verify that GitHub Actions (`Deploy Learn Table to GitHub Pages`) triggers/completes cleanly so `https://watcharapolaomsawat.github.io/learn-table/` stays up to date.
