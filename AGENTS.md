# Peppermint Tracker project guidance

## Project scope

- Treat work in this repository as work on the Peppermint Tracker application unless the user explicitly says otherwise.

## Delivery conventions

- Keep changes local and uncommitted by default. Run local checks before handing off.
- Only create a Vercel preview when the user explicitly requests one. For a requested preview, batch related changes into one commit, verify the deployment for that commit, and share the direct `*.vercel.app` link.
- Never push to `main` unless the user gives the command `CP` (case-insensitive). It means commit and push the requested changes to `main`. A preview request does not authorize a production push.
- Check remote history before pushing. Use a normal push and preserve existing work. CP alone does not authorize a force push.
