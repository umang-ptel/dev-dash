# Collecting each section

Run the independent sources in parallel. Each source is independent: a failure marks only that source in `meta.sources` and keeps its previous snapshot.

## GitHub (`gh` CLI)

```sh
# Your open PRs
gh search prs --author=@me --state=open --json number,title,repository,url,updatedAt,createdAt,isDraft --limit 30
# For each of them: review state, checks, mergeability, size
gh pr view <n> -R <owner/repo> --json reviewDecision,statusCheckRollup,mergeable,additions,deletions,comments,headRefName
#   checks: count statusCheckRollup items by (conclusion // state):
#   SUCCESS/NEUTRAL/SKIPPED = pass, FAILURE/ERROR/CANCELLED/TIMED_OUT = fail, empty/PENDING/IN_PROGRESS/QUEUED = pending

# Review requests addressed to you, directly or through a team
gh search prs --review-requested=@me --state=open --json number,title,repository,url,author,createdAt,updatedAt --limit 30

# Team queue: every open PR in each teamRepo
gh pr list -R <owner/repo> --state open --limit 60 --json number,title,author,createdAt,updatedAt,isDraft,url,reviews,reviewRequests
#   reviewers = reviews grouped by author.login, keeping the last APPROVED/CHANGES_REQUESTED, else COMMENTED
#   requestedFromMe = reviewRequests contains your login, or the PR is in the review-requested search above

# Recently merged
gh search prs --author=@me --merged --sort updated --json number,title,repository,url,closedAt --limit 10   # closedAt is mergedAt

# Commits for activity and standup (last 3 days)
gh search commits --author=<login> --committer-date=">=<YYYY-MM-DD>" --json sha,commit,repository,url --limit 30
```
On Windows PowerShell, `--jq` strings with inner double quotes break. Pipe the JSON to `ConvertFrom-Json` instead, or write the jq program to a file.

## Jira (Atlassian MCP)

Use `searchJiraIssuesUsingJql` with `cloudId` from the config, `responseContentFormat: "markdown"` and `maxResults: 100`:

```
(assignee = currentUser() OR reporter = currentUser() OR "<devAssignedField>" = currentUser()) AND sprint in openSprints() <extraJql> ORDER BY status ASC, updated DESC
```
**Token budget:** never use `view: "evidence"`/`"full"` or `fields: ["*all"]`. Those responses run to 60 KB or more. Pass only `fields: ["summary","status","issuetype","priority","assignee","updated","customfield_10020"]` (the default compact view). The sprint comes back in `fields.customFields.Sprint.value[]`.

Roles: run one query per role rather than reading the reporter and Dev Assigned fields:
- `assignee = currentUser()`
- `reporter = currentUser()`
- `"Dev Assigned" = currentUser()`

Each with `AND sprint in openSprints()`. A ticket's roles are the queries that returned it.

The dashboard's **↻ Refresh** button does exactly this from the page through the user's connectors, with no Claude tokens. When `snapshot/jira.asOf` is under 2 hours old, skip this source on a scheduled refresh.

- **Big results:** the output is often saved to a file. Extract it with `ConvertFrom-Json` (PowerShell) or `jq` and don't read the whole file.
- **Roles:** `assignee.accountId == me` → `assignee`, `reporter.accountId == me` → `reporter`, the Dev Assigned field contains me → `dev`.
- **Sprint:** the `customfield_10020` entry with `state == "active"` gives `name`, `startDate`, `endDate`, `goal` and `boardId`.
- **Ticket moves for activity:** run the same JQL with `updated >= -3d` and add the `changelog` expand if the tool supports it. Otherwise list the tickets updated in the last 3 days with their current status.

## News (WebSearch, standard mode)

Run two or three generic searches. Never include anything that identifies the user.

- `software developer news this week <Month YYYY>`
- `<topic> release OR security advisory <Month YYYY>`, once for each of the top 2 topics in the config
- `Hacker News top stories <date>`

Keep `config.news.maxItems` items. Prefer items from the last 7 days that are relevant to the configured topics. Use the article's own URL when the result gives one, otherwise the digest URL. Write a plain one- or two-sentence summary for each item. Drop anything whose date you can't place in the last 10 days.

## Headlines: general news (WebSearch, standard mode)

Run two generic searches: `top news headlines <today's date>` and `<config.news.region> news today <date>`. The region comes from the config, for example "Canada". Keep 5 to 8 items across world, business, tech and the region, tagged `world | business | tech | <region>`. Use only stories whose date you can place in the last 3 days. If the newest you can confirm is older, use it anyway and give its date in the summary. Neutral, one- or two-sentence summaries. No opinion pieces. Write them to `briefing.headlines`, which has the same shape as `news`.

## Markets (WebSearch)

For the indices and watchlist, search `<name> close <date>`. Record only figures a result states for a specific date, and put that date in `asOf`. If the most recent close you can find is older than 2 trading days, still show it with its date, and say so in `markets.note`. Never estimate. If `markets.enabled` is false, skip this source and omit `markets`.

## Focus, standup, activity (derived; no new calls)

**Never write a bare id.** Every Jira key or PR number in focus, standup, activity, ideas and plans must be followed by a short form of its title. Examples: `XR2PD-17597 My Business Products page`, `#9433 Permissions page migration`. Readers can't tell what an id is about. The page also links ids and shows any missing titles, but write them anyway, because the copied standup is pasted elsewhere. For activity items, set `ref` to the id and `text` to what happened. The page shows the title from `ref`.

- **Standup:**
  - *Yesterday*: merges, PRs opened, ticket status moves and notable commits since the previous working day.
  - *Today*: open tickets assigned to the user or marked dev, plus P1 todos.
  - *Blockers*: failing checks, merge conflicts, PRs waiting more than 2 days for review, and tickets blocked or flagged.
  - Keep each line under about 15 words and use ticket keys.
- **Focus:** see the ranking in `schema.md`. Each item gets a one-line `why`.
- **Activity:** merges, opens, ticket moves and reviews the user gave, from the last 7 days.
