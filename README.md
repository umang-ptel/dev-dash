# Dev Dash

A Claude Code plugin that gives each developer a private dashboard on claude.ai. It shows:

- your PRs, plus a team review queue,
- your Jira sprint board, including tickets where you are the assignee, the reporter or the dev assigned,
- a standup draft and three focus items,
- **Later**: one list for everything you want off your mind. Tasks and ideas are expanded into plans by Claude. Links to read get summarized. Notes open for writing.
- **News**: headlines, dev news and markets on one page.

## Install

```text
/plugin marketplace add <owner>/dev-dash        # or a local path: /plugin marketplace add C:\Code\dev-dash
/plugin install dev-dash@dev-dash
/dev-dash:setup
```

You need:

- the `gh` CLI, logged in (`gh auth status`),
- the Atlassian MCP connected in Claude Code, for Jira,
- a claude.ai account. The dashboard is an artifact, private to you by default.

## Commands

| Command | What it does |
| --- | --- |
| `/dev-dash:setup` | Creates `~/.claude/dev-dash/config.json`, publishes your dashboard and runs the first refresh |
| `/dev-dash:refresh [github\|jira\|briefing\|reading]` | Pulls fresh data into the dashboard |
| `/dev-dash:triage [all\|item]` | Expands queued ideas with priority, estimate, suggestions, questions, plan and risks, using repo and ticket context |
| `/dev-dash:add [todo\|read\|note] <text>` | Captures something from the terminal |
| `/dev-dash:tempo [draft\|log]` | Drafts this week's Tempo timesheet (8h/day), or logs the approved days to Jira/Tempo |
| `/dev-dash:schedule [08:55 13:05]` | Refreshes automatically at those times while the session is open (jobs expire after 7 days) |
| `/dev-dash:customize <change>` | Reshapes your dashboard: hide, reorder or rename tabs, add a custom tab from any source, or change the page itself |

## Make it yours

The template is a starting point. Each developer's dashboard is their own, so just ask:

- "Hide Notes and put Sprint first." This is a settings change: Claude writes `settings/layout` and the page updates live.
- "Add a tab with my Confluence pages from this week." This is a custom tab: Claude adds an entry to `dashboard.extras` in your config, with instructions for collecting it, and fills it on every refresh.
- "Add a burndown chart to Sprint." This is a page edit: Claude changes your own copy at `~/.claude/dev-dash/dashboard.html` and republishes it. Plugin updates are merged into your copy instead of overwriting it.

You can also just ask, for example "add 'look into flaky export test' to my dash" or "what's on my dash?". The `dev-dash` skill handles it.

## How it works

- `templates/dashboard.html` is the page. It holds no personal data.
- Your data lives in the artifact's own store, with access rules that let only you (and editors you add) read or write it. Sharing the link doesn't expose your lists.
- Claude Code writes `snapshot/*` documents on refresh. You and Claude share `todos`, `reading` and `notes`.
- The page can ask Claude directly (**Expand with Claude**) on your own Claude account. For a deeper pass with repo context, **Queue for Claude Code** marks the item and `/dev-dash:triage` picks it up.
- The data model is in `skills/dev-dash/references/schema.md`. The collection recipes are in `skills/dev-dash/references/collect.md`.

## Unattended refresh

`/dev-dash:schedule` runs inside a live session. To refresh with no session open, use a **Claude routine** (a scheduled cloud agent; see `/schedule` and https://claude.ai/code/routines). Point it at this repo, attach the Atlassian and Microsoft 365 connectors, and give it your config values (artifact URL, Jira cloudId and accountId, GitHub login) in the prompt, because the cloud agent can't read `~/.claude`.

Local headless `claude -p` from an OS scheduler does **not** work: it has no access to the artifact database (`ArtifactData`).

## Tempo

The **Tempo** tab is your week's timesheet. Claude drafts each weekday to 8h from your Teams meetings, Jira tickets and GitHub commits/PRs. You edit any cell (it stays pinned), tick **Approve** under a day, and Claude logs the approved days as Jira worklogs, which Tempo picks up. Run `/dev-dash:tempo` to redraft, or `/dev-dash:tempo log` to log now. Set `tempo.autoLog` to `"previous-day"` to log every past weekday without approving it.

## Configure

Edit `~/.claude/dev-dash/config.json`. The example is in `templates/config.example.json`.

- `github.teamRepos`: the repos whose open PRs appear in the team queue.
- `jira.devAssignedField`: the name of your "Dev Assigned" custom field.
- `reviewAskTemplate`: the text the **Ask for review** button copies. `{url}` is replaced with the PR link.
- `news.topics`, `markets.watchlist`, `schedule.times`.

**Teams mentions:** pasted text can't carry a real Teams mention, so the default message leaves it out and ends with a space after "Thanks!". Type `@everyone` there and pick it from the popup.

## Roadmap

See `docs/ROADMAP.md`. Next up is **Review with Claude** on the team queue, which runs your team's PR-review skill in a subagent.
