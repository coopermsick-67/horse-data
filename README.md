# MAC Equine Intelligence Pro · Horse Data

[Open the daily journal](https://github.com/coopermsick-67/horse-data/tree/journal) · [Check updates](https://github.com/coopermsick-67/horse-data/actions/workflows/daily.yml) · [Windows ZIP](https://github.com/coopermsick-67/horse-data/archive/refs/heads/main.zip)

GitHub runs the cloud journal while your devices are off. Open the **journal** branch and select a date to see each race, post time, predicted first three, WPS leader when available, published finish and grade. The home table tracks accuracy by date and track. Use the cloud record for continuous history. The optional Windows dashboard polls more frequently and keeps its own history.

Both editions run deterministic code without ChatGPT, an OpenAI key or a betting account. No wagers are submitted. Existing ChatGPT reminders and the original hosted journal are independent. This project does not change them. Keep this repository private.

## Windows 11 setup

1. Install [Node.js 24 LTS or newer](https://nodejs.org/en/download). Alternatively run the PowerShell command below, then open a fresh terminal.
2. While signed in to GitHub, download the **main** branch from the Windows ZIP link. Right-click the ZIP, choose **Extract All**, then open the extracted folder. No Git or npm install is needed.
3. Double-click **Install-Windows.cmd**. It copies the runner to your Windows profile and registers a limited, current-user Task Scheduler task. It starts immediately, checks that the local service responds and opens [your dashboard](http://127.0.0.1:47831/).
4. Look for the last check and track count. Allow about a minute for the first download. Expand any race to see prior versions. Use the date picker for later cards. Close the browser when finished.

```powershell
winget install --exact --id OpenJS.NodeJS.LTS
```

The computer must be awake, online and signed in for **local** collection. Locking the screen is fine. The task starts at each sign-in, attempts up to five restarts after failures and works on battery. The dashboard listens on loopback only. It has no incoming internet or LAN listener. Reopen with **Open-Journal.cmd** or bookmark the link. The Windows database starts empty, so earlier cloud forecasts stay in GitHub.

To run without installing the task, open PowerShell in the extracted folder and run these commands. Stop the foreground service with Ctrl+C. Run only one instance at a time.

```powershell
node --version
node --test
node server.mjs
```

### Maintenance

- **Status** — In Task Scheduler, look for “MAC Equine Journal” followed by your Windows user ID. If blocked by company policy, run in the foreground. The local health endpoint is [here](http://127.0.0.1:47831/health).
- **Updates** — Download a fresh ZIP, extract it and rerun the installer. It leaves your data folder intact. Code changes require reinstalling locally.
- **Backup** — Stop the scheduled task first. Copy the entire `%LOCALAPPDATA%\MACEquine\data` folder, including any SQLite sidecar files. Restart the task after copying. Keep this directory private.
- **Removal** — Double-click **Remove-Windows.cmd** to remove the task. Files and history stay on disk. Delete the local MACEquine folder yourself only after saving any needed history. This does not stop the cloud journal.
- **Troubleshooting** — Test `node probe.mjs` for a read-only provider check. Network errors and field discrepancies appear on the dashboard. If port 47831 is occupied, stop the other journal process. The program never fabricates an earlier prediction after a restart.

## What runs and when

| Component | Timing | Data |
| --- | --- | --- |
| GitHub Actions | Every hour at minute 13 UTC, also minute 43 from 16 through 04 UTC and 11–12 UTC | Private journal branch with one Markdown and one JSON file per meeting date |
| Local service | Immediately, then 10 minutes after each refresh completes | SQLite in your Windows profile |
| Local screen | Every 30 seconds while open | Reads the local database only |

Extra checks cover the hours before the morning and late-night reports. Runners can start late. Cloud updates also run when the ingestion code changes. To start one yourself choose **Actions → Daily race journal → Run workflow** on main. To pause cloud collection use the workflow menu and **Disable workflow**. GitHub charges Actions minutes against your account's shared quota. There are 39 scheduled starts per day, or 1,209 over 31 days. Each refresh job has a two-minute timeout. Check usage and set a hard spending budget if appropriate. No paid subscription is required by the code.

The source is the public [Turf Archive entries index](https://turfarchive.com/entries/) and dated track cards. The source labels its same-day data as Daily Racing Form. It can lag, change markup or omit entire tracks. Coverage counts show the cards discovered and loaded. The service does not have a TwinSpires account-specific feed. International, harness and other meetings or restricted pools may be missing. Compare against the [TwinSpires program](https://www.twinspires.com/) for actual availability. There is no guarantee of live tote prices. Check data permissions before using or sharing records.

The runner checks today's Eastern card, looks ahead after 8 p.m. ET and revisits outstanding races from yesterday until noon ET. Morning-line data is an advance snapshot. Open races get a new version for changes to entrants, prices, conditions or picks. A race locks on a closed status or one minute before the earlier of the initial and current post. A stale or missing board, unverifiable field, coupled interests, short field or ambiguous finish may cause a pass or review. Alternate entries count only when the published active field reconciles. Special finishes and conflicts require review. Unresolved paper items are retried at 7 a.m., 11 a.m., 5 p.m. and 11 p.m. Eastern during the following seven days.

## How grading works

- The MAC 2.1 engine normalizes complete odds and estimates ordered finishes with a proportional probability model. Its standard WPS ranking maximizes the expected number of win, place and show qualifying finishes. Specialist checks require eligible input data. The default public board is a morning-line benchmark. Fitted form weights cannot supply missing past runs.
- A tie is displayed with an asterisk. The WPS selection is blank when there is no unique eligible leader. A displayed WPS leader does not establish that a show pool is offered. Outside the supported flat-racing scope the program can display a price-based order without a WPS selection.
- A clear published final is matched against the last valid pre-race snapshot. The feed is a single source. Missing or conflicting outcomes, changes requiring review, cancellations and missed races stay out of the accuracy denominator. A later contradictory podium removes the score pending review. The record retains snapshot and result revisions.
- Win, top two and top three measure the first selection. Covered counts winners among any of the three. Pair requires first and second in order. Box requires all three in any order. Exact requires the full order. Positions do not measure profit. No retraining or performance guarantee is implied.

## Optional authorized provider

The local adapter accepts a consolidated HTTPS JSON feed using [this contract](FEED.md). That is the extension point for more tracks when you have an authorized feed. Never put passwords, session cookies, tokens, database backups or raw private training archives in GitHub.

## Source

The local runner, frontend, task installer, cloud job, database and tests are included here. The scoring engine files originate from MAC Equine Intelligence Pro 2.1.0 revision `f0db672`. The private plugin and earlier ChatGPT Site remain separate deployments.

## Paper returns

Each ranked race uses the first horse in the last eligible, saved pre-race ranking for a $2 win, $2 place and $2 show simulation. The same saved order also gets one $1 straight trifecta. This includes price-only orders with no separate WPS leader. Exclude unranked races. There is no bankroll, deposit, bet submission or stop based on cumulative returns. The paper plan is $7 per full race.

- A horse in first can collect three legs, second can collect two and third can collect show. The exact trifecta must match the full order. A published 50-cent dividend scales by two to the $1 simulation.
- The public adapter uses the standard US $2 WPS reporting convention for recognized US tracks where a specific unit is absent. That assumption and provider data require confirmation against official charts before counting verified validation returns. Trifectas require an explicit base and matching order. Missing prices, unidentified tracks with unknown WPS bases, disputes, changed fields or ambiguous scratches can leave a race pending.
- Totals use integer cents. Settled net equals gross returns including winning stakes minus settled cost. ROI divides net by settled cost. Unavailable legs, pending amounts and refunds are shown separately. The day stays provisional when incomplete. A late correction replaces the settled contribution from the same race and keeps the prior result in its history.
- Results appear in the journal branch under the race date and in the local dashboard after reinstalling. The scheduled reports start on December 20, 2026. Earlier examples are outside the prospective sample. Single-source results may differ from the independently reconciled report.
