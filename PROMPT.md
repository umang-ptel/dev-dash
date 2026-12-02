# Dev Dash: the brief

This is the original request rewritten as a spec. The plugin is built from it.

## Goal

Build a Claude Code plugin that gives every developer one private, always-current dashboard for the day. It answers four questions at a glance:

1. What is waiting on me?
2. What is my team waiting on?
3. Where does my sprint stand?
4. What should I do next?

The dashboard also gives them a place to dump ideas that Claude turns into plans.

## Users and constraints

- Any developer on the team installs the plugin and gets their own dashboard. Nothing about one dev is hard-coded.
- Sources:
  - GitHub through the `gh` CLI.
  - Jira through the Atlassian MCP. "My tickets" means the assignee, the reporter, or the custom "Dev Assigned" field.
  - The public web for news and markets.
- The dashboard is a claude.ai artifact. It is private by default. Its data lives in the artifact's store, so the dashboard and Claude Code read and write the same lists.
- It refreshes on demand (`/dev-dash:refresh`) or at set times (`/dev-dash:schedule`).
- Keep it simple. The main to-do list is one line per item. Detail lives behind a click.

## What the dashboard contains

| Area | What it shows | What you can do |
| --- | --- | --- |
| Header | Sprint name, day N of M, end date, last refresh time and its health | Copy the refresh command |
| At a glance | Your open PRs, reviews requested from you, tickets in flight, working days left | |
| Focus today | The three things Claude ranks highest, each with a reason | |
| Standup draft | Yesterday, today and blockers, from commits, PRs and ticket moves | Copy it for standup |
| Pull requests: Yours | Review state, checks, conflicts, size, age | **Ask for review** shows "Hi, can I please get reviews for this PR? link. Thanks!" in a confirm dialog, then posts it to the configured Teams chat tagged @Everyone (or copies it) |
| Pull requests: Team queue | Every open team PR. Ones that request your review come first, the rest oldest first, each with its reviews so far | **Review with Claude** (planned; see ROADMAP) |
| Pull requests: Recently merged | Your merges from the last 10 days | |
| Sprint board | Columns in workflow order. Each card shows its type, key, summary and your role on it (assignee, reporter, dev). Includes a progress bar | Filter: everything with your name, or only what you're assigned to or developing |
| Recent work | Timeline of merges, opened PRs, commits and ticket moves | |
| Ideas & to-do | A simple ordered list | Add, drag or use the keyboard to reorder, tick done. Click an item to open its expansion: priority, estimate, summary, suggestions, questions you can answer inline, plan and risks. **Expand with Claude** gives a quick take in the page. **Queue for Claude Code** gets a deep take with repo context through `/dev-dash:triage` |
| Read later | Saved links with your note, and a two-line summary Claude adds on refresh | Mark read, remove |
| Notes | Scratch notes that save as you type | Pin, delete |
| Dev briefing | 6 to 8 summarized items from dev newsletters and Hacker News, filtered to your topics | |
| Markets | Indices and your watchlist, each with its as-of date | |

## Non-goals for v1

- Nothing is posted without a confirm. Ask for review shows the exact message and who it tags before it sends.
- No automated PR reviews yet. The button exists and the design is in ROADMAP.md.
- No server-side scheduler. Schedules run inside a Claude Code session, or through `claude -p` from your OS scheduler.
