# Deployment

- Never deploy, run migrations against, or change configuration of a shared environment without explicit user confirmation in this session.
- `preview` (vercel): deploys via every pull request (automatic).
- `production` (vercel): deploys via merge to main. Requires explicit approval.
- Use the `deploy` skill for the full pre-deploy checklist.
