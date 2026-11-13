---
name: jira-tempo-logging
description: Draft and log the user's weekly Jira/Tempo hours on purefacts.atlassian.net. Builds each weekday to 8h from Teams meetings (Outlook calendar), Jira ticket activity and GitHub commits/PRs, writes the draft to the Dev Dash Tempo tab, and logs approved days as Jira worklogs (which Tempo reads). Use when the user asks to log hours, fill Tempo, do their timesheet, add worklogs, or check weekly hours.
---

# Jira / Tempo hours

Tempo reads native Jira worklogs, so logging = adding Jira worklogs through the Atlassian MCP. Tempo-only fields (accounts, work attributes) are not available.

Dev Dash shows the week in its **Tempo** tab (`tempo/<weekStart>` in the artifact db; shape in `../dev-dash/references/schema.md`). The page is where the user reviews, edits and approves. This skill drafts it and logs it.

## Constants

| Setting | Value |
|---|---|
| Site / cloudId | `config.jira.site` / `config.jira.cloudId` (purefacts: `330b2b8d-8045-466f-9937-1b7d864e6dec`) |
| Timezone | `America/Toronto`. Offset in `started`: `-0500` (EST, early Nov to mid Mar) or `-0400` (EDT). Compute it from the date; don't hard-code. |
| Day target | `config.tempo.dailyHours` (default **8h**), Mon to Fri |
| Granularity | 15 min (0.25h) |
| Ceremony epic | `XR2PD-13968` |

## Tools (Atlassian MCP v2 = `mcp__claude_ai_Atlassian_MCP__*`)

| Need | Call |
|---|---|
| Ticket details | `getJiraIssue` |
| Find tickets | `searchJiraIssuesUsingJql` |
| Read worklogs | `executeRead` name `listJiraIssueWorklogs`, inputs `{ issueIdOrKey, startedAfter, startedBefore }` (epoch ms, half-open range) |
| Add / edit worklog | `executeWrite` name `addOrEditJiraIssueWorklog`, inputs `{ issueIdOrKey, timeSpent: "1h 30m", started: "2026-11-09T09:00:00.000-0500", comment }`; pass `worklogId` to edit |
| Delete worklog | `discover` "delete jira worklog", then `executeDestructive`. Only when the user explicitly asks. |
| Meetings | `mcp__claude_ai_Microsoft_365__outlook_calendar_search` with `query: "*"`, the week's range, `order: "oldest"`, `limit: 25`, paged by `offset` |

If only the v1 server (`mcp__plugin_design_atlassian__*`) is available, use `addWorklogToJiraIssue` (same fields; the comment field is `commentBody`). It is deprecated; tell the user once.

## Ceremony tickets (children of XR2PD-13968)

| Key | Use for meetings whose subject matches |
|---|---|
| XR2PD-15957 | Daily Standup: `standup`, `daily`, `daily progress`, `scrum` |
| XR2PD-15959 | Estimation Meeting: `estimation`, `refinement`, `grooming`, `backlog` |
| XR2PD-15956 | Sprint Planning: `planning` |
| XR2PD-15954 | Retro: `retro` |
| XR2PD-15955 | Demo: `demo`, `sprint review` |
| XR2PD-13969 | Meetings/Walkthroughs: everything else (1:1s, syncs, walkthroughs, check-ins, townhalls) |

If the subject itself contains a Jira key (e.g. `XR2PD-15957: PureRewards Daily Progress`), use that key. For an unknown ceremony: `parent = XR2PD-13968 AND summary ~ "<name>"`.

## Draft a week (`/dev-dash:tempo` or `/dev-dash:tempo draft [week]`)

The week is Monday to Friday of the current week unless one is named. Draft every day up to and including today. Leave future days empty except for their meetings.

1. **Read state.** `ArtifactData get tempo/<weekStart>`. Keep its `version`. Note the `pinned` cells, the rows with `kind: "manual"`, `approved` and `logged`.
2. **Existing worklogs.** JQL `worklogAuthor = currentUser() AND worklogDate >= "<mon>" AND worklogDate <= "<fri>"`, then `listJiraIssueWorklogs` on each hit for the week's range, keeping only the user's own (`author.accountId == config.jira.accountId`). A day that already has worklogs is treated as logged: put those hours into the grid as they are and add the day to `logged` with the worklog ids. Never draft over a logged day.
3. **Meetings.** Search the calendar for the week. Drop cancelled events (`isCancelled` or a subject starting `Canceled:`), all-day events, events shown as `free`, and events the user declined. Hours = end minus start, rounded to 0.25. Map each meeting to a key with the table above. One `meeting` row per key, and a `meetings[]` entry per event.
4. **Work signals, per day:**
   - GitHub: `gh search commits --author=<login> --committer-date=">=<mon>"` and `gh search prs --author=@me --updated=">=<mon>"`. Take the Jira key from `[KEY]` in the title or message.
   - Jira: tickets where the user is assignee or dev in the open sprint (`snapshot/jira`, or the JQL in collect.md), plus any key from GitHub that isn't in the sprint (fetch it with `getJiraIssue`). Status moves come from `listJiraIssueChangelogs` when needed.
5. **Allocate each day** so its total is exactly the day target:
   - Dev hours = target − meetings − pinned dev cells.
   - Weight the candidate tickets for that day:
     - commit or PR merged that day: 3
     - PR opened or reviewed that day, or a status move by the user: 2
     - the ticket that day's commit or merge comes from, on each of the 1 or 2 working days before it (the work that led up to it): 2
     - assigned or dev ticket in Dev in progress or In Code Review: 1
     - assigned ticket in QA (QA support): 0.5
   - Keep the top 2 or 3 tickets. Split the dev hours in proportion to their weights, rounded to 0.25. Put any rounding remainder on the top ticket. Never give a ticket less than 1h.
   - On a day with no signals, carry forward the previous day's tickets. If it is the first day of the week, use the in-progress assigned and dev tickets, split evenly.
   - Prefer real ticket work over the generic meetings ticket. Every hour lands on a ticket the user actually has their name on or committed to.
6. **Worklog descriptions** (`comment`, one per row): a short, concrete line about what was done, from the commit and PR titles and the ticket summary. Example: `Permissions page React migration: list + edit dialog, review fixes, merged #9433`. For meetings, use the meeting name. No filler.
7. **Merge with the user's edits.** Keep every `pinned` cell, every `manual` row and every existing `comment` the user changed. Recompute only the unpinned cells. Never touch `logged` days, `approved` flags or `pinned`.
8. **Write** `tempo/<weekStart>` with `set` pinned to the version from step 1 (or create it). Set `draftedAt`. Rows are sorted meetings first, then dev rows by week hours, descending.
9. **Report** a compact day by ticket table and flag any day that isn't exactly at target.

## Log approved days (`/dev-dash:tempo log`, and the 9 AM run)

1. `ArtifactData get tempo/<weekStart>` for this week and last week.
2. Days to log: `approved[d] == true` and not in `logged`. If `config.tempo.autoLog` is `"previous-day"`, also log every unlogged weekday before today in those two weeks, even if it isn't approved. The default is `"approved"`.
3. **Duplicate check, per day:** `listJiraIssueWorklogs` for each row key over `[day 00:00, day+1 00:00)` in Toronto time, keeping only the user's own. If any exist, skip that cell and record the ids you found.
4. For each row with hours > 0 that day, `addOrEditJiraIssueWorklog`. Run the calls in parallel.
   - `started`: the meeting's real start time for meeting rows. Dev rows go back to back from 09:00, skipping meeting slots.
   - `timeSpent`: `"Xh Ym"`.
   - `comment`: the row's `comment`.
5. Write `logged[d] = { at, worklogs: [{ key, id, hours }] }` with `update`, pinned to the version you read. Leave `approved` as it is.
6. Report: day, ticket, hours and worklog id, plus a link to each ticket. Flag any day that wasn't at target.

**Editing a logged day:** use `addOrEditJiraIssueWorklog` with the `worklogId` from `logged[d].worklogs`, then update the grid and `logged`. Delete only when the user asks.

## Parsing chat requests

| User says | Meaning |
|---|---|
| `All Day: Daily meeting 30m` | Every weekday this week: XR2PD-15957, 30m (overrides the calendar's length) |
| `<ticket> - Today: all remaining hours` | Today only: the ticket gets target − everything else |
| `<ticket> - All N days - remaining hours` | The first N weekdays of this week, each topped up to target |
| `Add 1h for Estimation meeting on <day>` | 1h on XR2PD-15959. Trim the biggest dev row that day so the day stays at target. |
| Jira browse URL | Take the key from the path |

Apply chat edits to the `tempo/<weekStart>` grid (mark the changed cells `pinned`), then log only if the user asked to log.

## Failures

| Symptom | Action |
|---|---|
| Issue not found or 403 | Check the key with `getJiraIssue`. Re-auth the Atlassian connector. The user needs Browse and Log Work on the project. |
| Calendar call fails | Draft without meetings, set `meta.sources.tempo` to `"error: calendar"`, and say so |
| Pinned write conflict | Re-read the doc, merge again from step 7, and retry once |
| Day > target after an add | Trim the largest unpinned dev cell that day. If everything is pinned, flag it and don't trim. |
| Tempo doesn't show the entry | Tempo syncs from Jira worklogs within a minute; refresh Tempo |
