# Briefings

Status: **As built.** Route: `/briefings`. Requirement: AR-F01.

Briefings are the notes the agent writes from a prepared fact pack. You read them here. You do not chat them into existence on this screen.

| Type | What the screen calls the schedule | What the paper agent actually runs |
|------|------------------------------------|------------------------------------|
| Morning | Daily 8:00 AM ET | 8:30 AM ET weekdays |
| End of day | Daily 4:15 PM ET | 4:15 PM ET weekdays |
| Weekly | Saturday 10 AM ET | 10:00 AM ET Saturday |
| Monthly | 1st Saturday | First Saturday, 10:00 AM ET |
| Quarterly | Jan / Apr / Jul / Oct | First Saturday of those months, 10:00 AM ET |

The morning label on the screen says 8:00. The job in the paper agent config is 8:30. Trust the job for when the note is produced.

## What you see

A type switch, date navigation, and the briefing body. An empty type tells you the agent has not posted one yet.

## What it will not do

The model does not POST the briefing. A no-agent publisher reads the briefing fence from the cron output and posts it. That publisher runs only on an agent that has a web API key. The live agent, until it has that key, does not schedule the publisher.

If today's morning or end-of-day note is still missing, and the web app has `HERMES_API_URL` and `HERMES_API_KEY`, the web process asks Hermes for a morning note after 7:00 ET and an end-of-day note after 16:00 ET, then stores the reply. The cron path is the primary one. This fallback does not cover weekly, monthly, or quarterly notes.
