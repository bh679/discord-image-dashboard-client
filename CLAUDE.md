# discord-image-dashboard-client — Developer Guide

<!-- Source: github.com/bh679/claude-templates/templates/repo/CLAUDE.md -->

This is the `discord-image-dashboard-client` sub-repo for the Discord Image Dashboard project.

- **Tech stack:** React, Vite, Tailwind CSS
- **Local dev port:** `5000`
- **Project orchestrator:** github.com/bh679/discord-image-dashboard

---

## Purpose

A web dashboard that displays all images aggregated from a Discord server over the last 7 days. Supports filtering by channel, user, date range, and media type.

---

## Setup

```bash
npm install
cp .env.example .env   # fill in your values
npm run dev
```

---

## Versioning

<!-- Full policy: github.com/bh679/claude-templates/standards/versioning.md -->

Format: `V.MM.PPPP` in `package.json`.

- Bump `PPPP` on every commit
- Bump `MM` on every merged feature (reset PPPP to `0000`)
- Bump `V` only for breaking changes

---

## Branching & Git

<!-- Full policy: github.com/bh679/claude-templates/standards/git.md -->

- Feature branches: `dev/<feature-slug>`
- All development in **git worktrees** (never directly on `main`)
- Commit after every meaningful unit of work
- Push immediately after every commit

### Blocked commands

The following are blocked in `.claude/settings.json`:
- `git push --force`
- `git reset --hard`
- `rm -rf`

---

## Build & Test

```bash
npm run build    # production build
npm run test     # unit tests
npm run preview  # preview production build locally
```

For E2E testing, use the Playwright setup in the project orchestrator repo.

---

## Key Files

| File | Purpose |
|---|---|
| `src/main.jsx` | Application entry point |
| `src/App.jsx` | Root component with routing |
| `src/components/ImageGrid.jsx` | Main image gallery component |
| `src/api/images.js` | API client for fetching image data |
| `package.json` | Dependencies and version |
| `.env.example` | Required environment variables |

---

## Environment Variables

Copy `.env.example` to `.env` and fill in values. Never commit `.env`.

Required variables:
- `VITE_API_URL` — URL of the bot API (default: `http://localhost:5001`)
