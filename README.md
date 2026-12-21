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

Each saved top three generates five separate simulations. Win $6, win/place $3 each and WPS $2 each use the first pick. The $6 box covers all six orders for $1 each. The $12 combined ticket uses WPS plus the box. Do not sum scenarios. No personal transactions or straight tickets are recorded.

Published gross dividends include winning stakes. US WPS uses a $2 reporting base where applicable. Box payouts require a known unit and final order. Pending and unavailable pools and refunds stay outside settled stake. The combined row can include a settled component while another is pending. A confirmed scratch voids the affected positions only. Late field changes remain separate from model grading. Check the date's optional days/YYYY-MM-DD.charts.json for chart-based paper supplements. The raw forecast and score history remain unchanged. Conflicting evidence needs review.

Compare full tickets on identical races, by track and cumulatively since Dec 20, 2026. Recheck at 500, 1,000 and 2,500 full tickets per strategy. Drawdown and losing streaks use closed tickets ordered by scheduled post. Dec 20 is retrospective for the added comparisons. Use later untouched days for prospective evaluation. Reinstall the Windows copy for dashboard changes. Local history is independent.

## A and C prospective paper trial

Race dates from December 21, 2026 use AC-1.0. Existing ABC-1.0 snapshots remain immutable. Reports use only their A and C rankings. The first review window runs through December 27 ET. The daily journal on the journal branch includes pre-race picks, price bands, closed tickets and matched results. Its JSON stores the exact input board and both lists together in each race's versions[].abc alongside the timestamp, field and source in the parent snapshot. The last eligible saved pre-race version controls both. Do not reconstruct missing picks after the race. A missing abc or experimentError is a coverage gap.

* A retains the original engine and ordering.
* C ranks every runner from 6/1 up, then uses 5/1 to below 6/1 to fill open slots. No ceiling. It passes without a qualifier. One or two qualifiers support only the three single-horse strategies. Three are required for both box scenarios. Keep actual eligibility and price-only picks visible.

The shared research score uses field-relative median and peak speed, volatility and sample-shrunk jockey and trainer win rates. Speed needs at least two recent figures, with usable data from at least 70% of the field and at least three runners. Connections have a similar coverage check. Only flat thoroughbreds use these signals. ITM rates are retained for audit, not counted twice. No invented pace, class, trip or distance ratings. If evidence is missing C can be price-only. Figures from dissimilar races can be misleading.

The form-only softmax and normalized inverse quoted prices are separate inputs. Raise the price share to 1.09, adjust by a capped log form-to-price ratio weighted 0.35 with form, 0.08 with connections only, or zero otherwise, then normalize. Price index equals proxy share times gross quoted price. Rank by proxy share times gross price raised to 0.86. This discounts very high payouts while retaining upside. These coefficients are fixed research choices. Neither proxy nor index is a calibrated probability or a demonstrated edge. Morning lines can move substantially. Only verified dividends establish final returns.

Five separate scenarios per model use the same stakes and settlement functions. The trial excludes open tickets from net until closed and excludes refunds from risk. AC matches fully active, closed tickets by race and strategy. Daily JSON stores trial.all and trial.AC. Net excluding the largest payout removes the entire highest gross ticket, including its stake. Read price-band results and drawdowns alongside total ROI. Single-source results remain provisional. Supplemental charts can list additional verified program strings in confirmedStarters and scratches. Unconfirmed alternatives stay pending. Keep retrospective analysis separate. No wager execution.

Research background includes [Snowberg and Wolfers on favorite-longshot bias](https://www.nber.org/papers/w15923) and [Benter on combining public and fundamental predictions](https://inthemoneypodcast.com/wp-content/uploads/2023/06/1994-benter.pdf). These motivate the design. They do not establish the coefficients or performance. Run the Node 24 test suite with npm test.

## C input checks and candidate evaluation

Research version C-audit-1 records deterministic controls in each new pre-race snapshot under research. They are diagnostics only. The official A and C lists and their five strategies are unchanged. Missing historical controls are left unscored. Daily JSON has a separate research section by discipline. Each matched comparison uses only complete tickets common to C and all controls. The price control removes form and connections. A second control uses form only to resolve equal prices. The reverse control flips program-number tie preference. Results include sensitivity to removing the largest payout or an entire track, plus a binary Brier check for A versus the normalized market on the same first choice. Calibration excludes chart supplements.

On December 21 before 08:00 Eastern each scheduled refresh also writes days/2026-12-21-overnight.md in the journal branch. It independently replays the last saved board from recorded inputs and measures whether losing individual types of evidence changes the C leader. The counts overlap. Replay failures and field-order instability need investigation before considering predictive changes. The pre-race checks do not establish which rule is better.

The December 20 development replay used reconstructed inputs on 65 common win tickets. C found 5 winners. The price control found 12, form only on ties found 10 and reversed tie order found 9. A single card cannot validate a replacement. Keep forward performance separate, check outcomes by track and review at existing evaluation milestones. Do not use these retrospective totals as live results.
