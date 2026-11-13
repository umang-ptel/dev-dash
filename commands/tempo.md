---
description: Draft this week's Tempo timesheet (8h/day from Teams meetings, Jira and GitHub) or log the approved days to Jira/Tempo
argument-hint: "[draft|log] [this|last|YYYY-MM-DD]"
---

Use the dev-dash skill and follow its **Tempo** procedure, which uses the jira-tempo-logging skill. Arguments: `$ARGUMENTS`

- With no argument, or `draft`, draft the week in the Tempo tab and don't log anything.
- `log` logs only the days approved in the Tempo tab, or every unlogged past weekday if `config.tempo.autoLog` is `"previous-day"`.
- A week is `this` (the default), `last`, or any date inside the week.

Finish with a day-by-ticket table and the dashboard link.
