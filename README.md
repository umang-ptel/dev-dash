# Dev Dash

A Claude Code plugin that gives each developer a private dashboard on claude.ai. It shows:

- your PRs, plus a team review queue,
- your Jira sprint board, including tickets where you are the assignee, the reporter or the dev assigned,
- a standup draft and three focus items,
- **Later**: one list for everything you want off your mind. Tasks and ideas are expanded into plans by Claude. Links to read get summarized. Notes open for writing.
- **News**: headlines, dev news and markets on one page.

## Install

For the PureRewards team. Run these in Claude Code:

```text
/plugin marketplace add umang-ptel/dev-dash
/plugin install dev-dash@dev-dash
/dev-dash:start
```

`/dev-dash:start` (same as `/dev-dash:setup`) looks up who you are from your own logins: your GitHub user from `gh`, and your Jira account and Microsoft 365 profile from the connectors. It then publishes your own private dashboard and fills it. Everything it shows is yours: your PRs, commits, tickets, meetings and worklogs. The team settings come preconfigured: the Jira site, the `xtiva-x/xcore` repo, the PureRewards-Dev review chat and the Tempo ceremony tickets.

You need:

- the `gh` CLI, logged in (`gh auth status`),
- the **Atlassian** and **Microsoft 365** connectors connected on claude.ai (Settings → Connectors). The page uses them directly; Claude Code uses them on refresh,
- a claude.ai account. The dashboard is an artifact, private to you by default.

To update later: `/plugin marketplace update dev-dash`, then `/dev-dash:setup` and choose **upgrade**. Your data and your own page edits are kept.

## Commands

| Command | What it does |
| --- | --- |
| `/dev-dash:start`, `/dev-dash:setup` | Creates `~/.claude/dev-dash/config.json`, publishes your dashboard and runs the first refresh |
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

Local headless `claude -p` from an OS scheduler can't write the artifact database (`ArtifactData` isn't loaded in `-p` mode).

**GitHub without a connector (Windows only, optional):** the page refreshes Jira and Tempo itself, but has no GitHub connector. `scripts/gh-refresh.mjs` fills that gap from your PC:

1. It collects the GitHub snapshot with your `gh` login (no Claude). If nothing changed since the last run, it stops there: 0 tokens.
2. When something changed (at most every 10 minutes), and once an hour as a check-in, one Haiku `claude -p` call copies it into a OneDrive file through the Microsoft 365 connector (under a cent). The byte count is checked, so a bad copy is refused.
3. The page reads that file with its own Microsoft 365 connector on open, every 5 minutes while open, and on **↻ Refresh**. A chip on the PRs tab shows the task's state: **PC sync on**, **quiet** (PC off or task paused) or **error**, with details on hover.

Setup: upload an empty `dev-dash-github.json` to your OneDrive once (ask Claude), put its ids in `config.github.relay` (`driveId`, `itemId`) and in `snapshot/meta.githubRelay.uri` (`file:///<driveId>/<itemId>`). Then schedule it, as a user task, no admin needed:

```
schtasks /create /tn "DevDash GitHub refresh" /sc weekly /d MON,TUE,WED,THU,FRI /st 08:00 /ri 5 /du 10:00 /tr "wscript.exe \"<repo>\scripts\gh-refresh-hidden.vbs\""
```

On a laptop, also let it run on battery. Otherwise Windows refuses every run while unplugged (last result `0x800710E0`) and the PRs tab goes stale. Run this in PowerShell:

```
$s = (Get-ScheduledTask "DevDash GitHub refresh").Settings; $s.DisallowStartIfOnBatteries = $false; $s.StopIfGoingOnBatteries = $false; $s.StartWhenAvailable = $true; $s.ExecutionTimeLimit = "PT15M"; Set-ScheduledTask "DevDash GitHub refresh" -Settings $s
```

It logs to `~/.claude/dev-dash/gh-refresh.log`.

This part has only been tested on Windows. On macOS or Linux, `/dev-dash:start` asks whether you want it scheduled with `cron`/`launchd` or skipped. Without it, GitHub data updates whenever you run `/dev-dash:refresh`.

## Tempo

The **Tempo** tab is your week's timesheet. Claude drafts each weekday to 8h from your Teams meetings, Jira tickets and GitHub commits/PRs. You edit any cell (it stays pinned), tick **Approve** under a day, and Claude logs the approved days as Jira worklogs, which Tempo picks up. Run `/dev-dash:tempo` to redraft, or `/dev-dash:tempo log` to log now. Set `tempo.autoLog` to `"previous-day"` to log every past weekday without approving it.

## Configure

Edit `~/.claude/dev-dash/config.json`. The example is in `templates/config.example.json`.

- `github.teamRepos`: the repos whose open PRs appear in the team queue.
- `jira.devAssignedField`: the name of your "Dev Assigned" custom field.
- `reviewAskTemplate`: the text the **Ask for review** button sends or copies. `{url}` is replaced with the PR link.
- `reviewChat`: the Teams group chat **Ask for review** posts to, as `{ "id": "19:…@thread.v2", "name": "My Team" }`. The id is the part of the chat link after `/chat/`, URL-decoded, or ask Claude to find it. Leave it `null` to only copy.
- `news.topics`, `markets.watchlist`, `schedule.times`.

**Ask for review:** opens a confirmation showing the exact message. **Send** posts it to your `reviewChat` as you, tagged `@Everyone` (a mention of the chat itself). **Copy instead** copies the text so you can paste it yourself.

## Roadmap

See `docs/ROADMAP.md`. Next up is **Review with Claude** on the team queue, which runs your team's PR-review skill in a subagent.
