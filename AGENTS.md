# Peppermint Tracker project guidance

## Project scope

- Treat work in this repository as work on the Peppermint Tracker application unless the user explicitly says otherwise.

## Delivery conventions

- Batch all related multi-file changes locally and push them as one atomic commit. Never push intermediate cross-file states that can trigger failing Vercel preview deployments.
- After pushing a branch or updating a pull request, wait for the latest Vercel deployment to finish and verify that the latest head commit succeeds.
- In every change handoff, include the direct clickable `*.vercel.app` preview URL, not only the Vercel dashboard or deployment-inspector URL.
- Do not merge a pull request into `main` until the user explicitly asks.
