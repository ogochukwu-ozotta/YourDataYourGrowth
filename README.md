# Google Calendar Review System

Turn your Google Calendar into a personal time-tracking and review dashboard — automatically.

---

## What It Does

This Apps Script project reads events from your Google Calendar, extracts structured categories from event titles, and populates a Google Sheet with:

- **Calendar Events Raw** — every tagged event with duration, date, and category
- **Weekly Summary** — total hours and category breakdown for the current week
- **Monthly Summary** — one row per month with category columns (great for charts)
- **Yearly Summary** — year-to-date totals by category

An optional weekly email delivers your summary straight to your inbox.

---

## Event Naming Convention

Every event you want tracked must start with a category tag in square brackets:

```
[CATEGORY] Event title
```

**Examples:**

| Calendar Title | Category |
|---|---|
| `[WORK] Deep focus session` | WORK |
| `[STUDY] Machine Learning chapter 4` | STUDY |
| `[HEALTH] Morning run` | HEALTH |
| `[CONTENT] Draft newsletter` | CONTENT |
| `[KIDS] School drop-off` | KIDS |
| `[SHOPPING] Grocery run` | SHOPPING |
| `[CONSULTATION] Client call` | CONSULTATION |

Events without a `[TAG]` are ignored entirely.

---

## Setup

### Step 1: Create the Google Sheet

Create a new Google Sheet named **Calendar Weekly Review Tracker** with these five tabs (exact names):

- `Config`
- `Calendar Events Raw`
- `Weekly Summary`
- `Monthly Summary`
- `Yearly Summary`

### Step 2: Populate the Config Tab

Add the following in columns A and B of the `Config` tab:

| Setting | Value |
|---|---|
| Calendar Name | *(your calendar name, e.g. "Personal")* |
| Lookback Days | `365` |
| Ignore All Day Events | `TRUE` |
| Minimum Duration Minutes | `15` |
| Weekly Email Enabled | `TRUE` |
| Weekly Email Recipient | *(your email address)* |
| Week Starts On | `MONDAY` |

> **Tip:** Leave `Calendar Name` blank to use your default Google Calendar.

### Step 3: Add the Script

1. In the Sheet, go to **Extensions → Apps Script**
2. Rename the project to `Calendar Review System`
3. Delete any default code and paste the full contents of `calendar-review-system.js`
4. Click **Save** (Ctrl/Cmd + S)

### Step 4: Run It

1. In the function dropdown, select `runCalendarReviewSystem`
2. Click **Run**
3. Grant the required permissions (Calendar, Sheets, Gmail)
4. Wait for the toast notification: *"Calendar data refreshed successfully!"*

### Step 5: Verify the Output

Check each tab:

| Tab | Expected |
|---|---|
| Calendar Events Raw | One row per tagged event |
| Weekly Summary | Current-week totals and category breakdown |
| Monthly Summary | One row per calendar month |
| Yearly Summary | Year-to-date totals |

**If `Calendar Events Raw` is empty**, check:
- `Calendar Name` in Config matches exactly (case-sensitive)
- Your event titles begin with `[CATEGORY]`
- Events aren't being filtered out by minimum duration or all-day rules

---

## Automation

### Using the Triggers UI (recommended)

1. In Apps Script, click the **clock icon** (Triggers)
2. Click **Add Trigger**
3. Function: `runCalendarReviewSystem`
4. Deployment: `Head`
5. Event source: `Time-driven`
6. Type: `Week timer` → choose your day and time

### Using the Script (alternative)

Run `createWeeklyTrigger()` once to set up a Monday 6am trigger automatically.

---

## Adding Charts

After your first successful run, add charts manually from the Google Sheet:

**Chart 1 — Monthly Hours Trend (Line Chart)**
- Data source: `Monthly Summary`
- X-axis: `Month`
- Series: `Total Hours`

**Chart 2 — Monthly Category Breakdown (Stacked Column Chart)**
- Data source: `Monthly Summary`
- X-axis: `Month`
- Series: All category columns

**Chart 3 — Yearly Category Totals (Pie or Bar Chart)**
- Data source: `Yearly Summary` (lower category table)
- One segment per category

> Charts are intentionally kept manual — the script refreshes data only, keeping it stable and easy to maintain.

---

## Configuration Options

| Setting | Type | Description |
|---|---|---|
| `Calendar Name` | String | Name of the calendar to pull from. Blank = default. |
| `Lookback Days` | Number | How far back to pull events. Default: 365 |
| `Ignore All Day Events` | Boolean | Skip all-day events. Default: TRUE |
| `Minimum Duration Minutes` | Number | Skip very short events. Default: 15 |
| `Weekly Email Enabled` | Boolean | Send a weekly email summary. Default: TRUE |
| `Weekly Email Recipient` | String | Email address for the weekly summary. |
| `Week Starts On` | String | `MONDAY` or `SUNDAY` |

---

## Dashboard Options

### Option A — Whole-Life Dashboard
Track everything: `STUDY`, `WORK`, `CONTENT`, `HEALTH`, `KIDS`, `SHOPPING`, `CONSULTATION`

### Option B — Professional-Growth Dashboard
Filter to growth categories only: `STUDY`, `WORK`, `CONTENT`, `CONSULTATION`

To filter categories, modify the `normalizeEvents_` function to add a category allowlist:

```javascript
const allowedCategories = ['STUDY', 'WORK', 'CONTENT', 'CONSULTATION'];
if (!allowedCategories.includes(category)) return;
```

---

## How It Works

```
Google Calendar Events
       │
       ▼
getTrackedCalendarEvents_()   ← pulls events by date range
       │
       ▼
normalizeEvents_()            ← extracts [CATEGORY], filters, computes durations
       │
       ├──► writeRawEvents_()        → Calendar Events Raw tab
       ├──► writeWeeklySummary_()    → Weekly Summary tab
       ├──► writeMonthlySummary_()   → Monthly Summary tab
       └──► writeYearlySummary_()    → Yearly Summary tab
                                            │
                                            ▼
                                    sendWeeklyEmail_() (optional)
```

The script rewrites summary tabs on every run — no duplicates, always fresh.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| Raw tab is empty | Calendar name mismatch | Check Config: exact calendar name |
| Raw tab is empty | No tagged events | Add `[TAG]` to event titles |
| Missing recent events | Lookback too short | Increase `Lookback Days` |
| Short meetings missing | Duration filter | Lower `Minimum Duration Minutes` |
| No email received | Email disabled or wrong address | Check Config settings |
| Script error on run | Permissions not granted | Re-run and grant all permissions |

---

## Files

| File | Description |
|---|---|
| `calendar-review-system.js` | Full Apps Script source code |
| `README.md` | This file |

---

## License

For personal and educational use. Adapt freely.
