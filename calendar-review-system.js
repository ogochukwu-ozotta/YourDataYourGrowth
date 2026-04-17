/**
 * =============================================================
 *  Google Calendar Review System — Apps Script
 *  Version: 1.0
 * =============================================================
 *
 *  SETUP INSTRUCTIONS:
 *  1. Create a Google Sheet with these tabs:
 *       Config | Calendar Events Raw | Weekly Summary
 *       Monthly Summary | Yearly Summary
 *  2. Open Extensions → Apps Script
 *  3. Paste this entire file into the editor
 *  4. Save and run: runCalendarReviewSystem()
 *  5. Grant permissions when prompted
 *  6. Set up a weekly time-driven trigger (optional)
 *
 *  EVENT NAMING CONVENTION (in Google Calendar):
 *     [CATEGORY] Event Title
 *     Examples:
 *       [WORK]    Focus on deep work
 *       [STUDY]   Machine Learning chapter 4
 *       [HEALTH]  Morning run
 *       [CONTENT] Draft newsletter
 *       [KIDS]    School drop-off
 *       [SHOPPING] Grocery run
 * =============================================================
 */

// ──────────────────────────────────────────────
//  MAIN ENTRY POINT
// ──────────────────────────────────────────────

/**
 * Main function — run this to pull and summarize your calendar data.
 * Can be called manually or via a time-driven trigger.
 */
function runCalendarReviewSystem() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const config = getConfig_(ss);
  const events = getTrackedCalendarEvents_(config);
  const rows = normalizeEvents_(events, config);

  writeRawEvents_(ss, rows);
  writeWeeklySummary_(ss, rows, config);
  writeMonthlySummary_(ss, rows);
  writeYearlySummary_(ss, rows);

  if (config.weeklyEmailEnabled) {
    sendWeeklyEmail_(ss, config);
  }

  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Calendar data refreshed successfully!',
    'Calendar Review System',
    5
  );
}

// ──────────────────────────────────────────────
//  CONFIGURATION
// ──────────────────────────────────────────────

/**
 * Reads the Config sheet and returns a structured settings object.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @returns {Object} config
 */
function getConfig_(ss) {
  const sheet = ss.getSheetByName('Config');
  if (!sheet) throw new Error('Missing Config sheet. Please create it first.');

  const values = sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues();
  const map = {};

  values.forEach(([key, value]) => {
    if (key) map[String(key).trim()] = value;
  });

  return {
    calendarName: String(map['Calendar Name'] || '').trim(),
    lookbackDays: Number(map['Lookback Days'] || 365),
    ignoreAllDayEvents: normalizeBoolean_(map['Ignore All Day Events']),
    minimumDurationMinutes: Number(map['Minimum Duration Minutes'] || 15),
    weeklyEmailEnabled: normalizeBoolean_(map['Weekly Email Enabled']),
    weeklyEmailRecipient: String(
      map['Weekly Email Recipient'] || Session.getActiveUser().getEmail()
    ).trim(),
    weekStartsOn: String(map['Week Starts On'] || 'MONDAY').trim().toUpperCase()
  };
}

/**
 * Converts various truthy representations to a boolean.
 * @param {*} value
 * @returns {boolean}
 */
function normalizeBoolean_(value) {
  if (typeof value === 'boolean') return value;
  const v = String(value).trim().toUpperCase();
  return v === 'TRUE' || v === 'YES' || v === '1';
}

// ──────────────────────────────────────────────
//  CALENDAR ACCESS
// ──────────────────────────────────────────────

/**
 * Fetches all calendar events within the configured lookback window.
 * Falls back to the default calendar if the named one isn't found.
 * @param {Object} config
 * @returns {GoogleAppsScript.Calendar.CalendarEvent[]}
 */
function getTrackedCalendarEvents_(config) {
  let calendar = null;

  if (config.calendarName) {
    const calendars = CalendarApp.getCalendarsByName(config.calendarName);
    if (calendars && calendars.length > 0) {
      calendar = calendars[0];
    }
  }

  if (!calendar) {
    calendar = CalendarApp.getDefaultCalendar();
  }

  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - config.lookbackDays);

  return calendar.getEvents(start, end);
}

// ──────────────────────────────────────────────
//  EVENT NORMALIZATION
// ──────────────────────────────────────────────

/**
 * Filters and normalizes raw CalendarEvent objects into plain row objects.
 * Events without a [CATEGORY] tag are skipped.
 * @param {GoogleAppsScript.Calendar.CalendarEvent[]} events
 * @param {Object} config
 * @returns {Object[]} rows
 */
function normalizeEvents_(events, config) {
  const rows = [];

  events.forEach(event => {
    const title = safeString_(event.getTitle());
    const category = extractCategory_(title);

    // Skip untagged events
    if (!category) return;

    // Optionally skip all-day events
    const isAllDay = event.isAllDayEvent();
    if (config.ignoreAllDayEvents && isAllDay) return;

    const start = event.getStartTime();
    const end = event.getEndTime();

    if (!start || !end) return;

    // Skip events below the minimum duration threshold
    const durationMinutes = Math.round((end.getTime() - start.getTime()) / 60000);
    if (durationMinutes < config.minimumDurationMinutes) return;

    const durationHours = round2_(durationMinutes / 60);
    const eventDate = new Date(start);
    const monthKey = Utilities.formatDate(start, Session.getScriptTimeZone(), 'yyyy-MM');
    const year = Utilities.formatDate(start, Session.getScriptTimeZone(), 'yyyy');
    const weekKey = getWeekKey_(start, config.weekStartsOn);

    rows.push({
      eventDate,
      start,
      end,
      durationHours,
      durationMinutes,
      category,
      title,
      calendar: event.getOriginalCalendarId ? safeString_(event.getOriginalCalendarId()) : '',
      allDay: isAllDay,
      monthKey,
      year,
      weekKey
    });
  });

  // Sort chronologically
  rows.sort((a, b) => a.start - b.start);
  return rows;
}

/**
 * Extracts the category tag from a title like "[WORK] Deep focus session".
 * Returns empty string if no tag is found.
 * @param {string} title
 * @returns {string}
 */
function extractCategory_(title) {
  const match = title.match(/^\s*\[([A-Za-z0-9 _-]+)\]/);
  if (!match) return '';
  return match[1].trim().toUpperCase();
}

/** @param {*} value @returns {string} */
function safeString_(value) {
  return value == null ? '' : String(value).trim();
}

/** @param {number} num @returns {number} */
function round2_(num) {
  return Math.round(num * 100) / 100;
}

/**
 * Returns the ISO-style week start date (Monday or Sunday) as 'yyyy-MM-dd'.
 * @param {Date} date
 * @param {string} weekStartsOn — 'MONDAY' or 'SUNDAY'
 * @returns {string}
 */
function getWeekKey_(date, weekStartsOn) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);

  const day = d.getDay(); // 0 Sun … 6 Sat
  const mondayBased = weekStartsOn === 'MONDAY';

  let diff;
  if (mondayBased) {
    diff = day === 0 ? -6 : 1 - day;
  } else {
    diff = -day;
  }

  d.setDate(d.getDate() + diff);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

// ──────────────────────────────────────────────
//  SHEET WRITERS
// ──────────────────────────────────────────────

/** Gets an existing sheet or inserts a new one with the given name. */
function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

/** Clears and rewrites a sheet with the provided 2-D array. */
function clearAndWrite_(sheet, values) {
  sheet.clearContents();
  if (!values || values.length === 0) return;
  sheet.getRange(1, 1, values.length, values[0].length).setValues(values);
}

/**
 * Writes all normalized event rows to the "Calendar Events Raw" tab.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {Object[]} rows
 */
function writeRawEvents_(ss, rows) {
  const sheet = getOrCreateSheet_(ss, 'Calendar Events Raw');

  const output = [[
    'Event Date',
    'Start',
    'End',
    'Duration Hours',
    'Duration Minutes',
    'Category',
    'Title',
    'Calendar',
    'All Day',
    'Month Key',
    'Year',
    'Week Key'
  ]];

  rows.forEach(r => {
    output.push([
      r.eventDate,
      r.start,
      r.end,
      r.durationHours,
      r.durationMinutes,
      r.category,
      r.title,
      r.calendar,
      r.allDay,
      r.monthKey,
      r.year,
      r.weekKey
    ]);
  });

  clearAndWrite_(sheet, output);

  // Apply number formatting to date/time and numeric columns
  if (sheet.getLastRow() > 1) {
    const dataRows = sheet.getLastRow() - 1;
    sheet.getRange(2, 1, dataRows, 3).setNumberFormat('yyyy-mm-dd hh:mm');
    sheet.getRange(2, 4, dataRows, 2).setNumberFormat('0.00');
  }

  sheet.setFrozenRows(1);
}

/**
 * Writes a summary of the current week's events to "Weekly Summary".
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {Object[]} rows
 * @param {Object} config
 */
function writeWeeklySummary_(ss, rows, config) {
  const sheet = getOrCreateSheet_(ss, 'Weekly Summary');

  const now = new Date();
  const currentWeekKey = getWeekKey_(now, config.weekStartsOn);
  const weeklyRows = rows.filter(r => r.weekKey === currentWeekKey);

  const totals = summarizeByCategory_(weeklyRows);
  const totalHours = round2_(weeklyRows.reduce((sum, r) => sum + r.durationHours, 0));
  const eventCount = weeklyRows.length;

  const output = [
    ['Metric', 'Value'],
    ['Week Key', currentWeekKey],
    ['Total Hours', totalHours],
    ['Event Count', eventCount],
    [''],
    ['Category', 'Hours']
  ];

  Object.keys(totals).sort().forEach(category => {
    output.push([category, round2_(totals[category])]);
  });

  clearAndWrite_(sheet, output);
  sheet.setFrozenRows(1);
}

/**
 * Writes per-month totals by category to "Monthly Summary".
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {Object[]} rows
 */
function writeMonthlySummary_(ss, rows) {
  const sheet = getOrCreateSheet_(ss, 'Monthly Summary');

  const categories = getAllCategories_(rows);
  const grouped = {};

  rows.forEach(r => {
    if (!grouped[r.monthKey]) {
      grouped[r.monthKey] = {
        totalHours: 0,
        eventCount: 0,
        categories: {}
      };
      categories.forEach(c => (grouped[r.monthKey].categories[c] = 0));
    }

    grouped[r.monthKey].totalHours += r.durationHours;
    grouped[r.monthKey].eventCount += 1;
    grouped[r.monthKey].categories[r.category] += r.durationHours;
  });

  const header = ['Month', 'Total Hours', 'Event Count'].concat(categories);
  const output = [header];

  Object.keys(grouped)
    .sort()
    .forEach(monthKey => {
      const row = [
        monthKey,
        round2_(grouped[monthKey].totalHours),
        grouped[monthKey].eventCount
      ];

      categories.forEach(category => {
        row.push(round2_(grouped[monthKey].categories[category] || 0));
      });

      output.push(row);
    });

  clearAndWrite_(sheet, output);
  sheet.setFrozenRows(1);
}

/**
 * Writes a year-to-date summary to "Yearly Summary".
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {Object[]} rows
 */
function writeYearlySummary_(ss, rows) {
  const sheet = getOrCreateSheet_(ss, 'Yearly Summary');

  const currentYear = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    'yyyy'
  );
  const yearRows = rows.filter(r => r.year === currentYear);

  const totalHours = round2_(yearRows.reduce((sum, r) => sum + r.durationHours, 0));
  const eventCount = yearRows.length;
  const categoryTotals = summarizeByCategory_(yearRows);

  const output = [
    ['Metric', 'Value'],
    ['Year', currentYear],
    ['Total Hours', totalHours],
    ['Event Count', eventCount],
    [''],
    ['Category', 'Hours']
  ];

  Object.keys(categoryTotals)
    .sort()
    .forEach(category => {
      output.push([category, round2_(categoryTotals[category])]);
    });

  clearAndWrite_(sheet, output);
  sheet.setFrozenRows(1);
}

// ──────────────────────────────────────────────
//  AGGREGATION HELPERS
// ──────────────────────────────────────────────

/**
 * Sums duration hours grouped by category.
 * @param {Object[]} rows
 * @returns {Object} { CATEGORY: totalHours }
 */
function summarizeByCategory_(rows) {
  const totals = {};
  rows.forEach(r => {
    totals[r.category] = (totals[r.category] || 0) + r.durationHours;
  });
  return totals;
}

/**
 * Returns a sorted list of all unique categories across all rows.
 * @param {Object[]} rows
 * @returns {string[]}
 */
function getAllCategories_(rows) {
  const set = {};
  rows.forEach(r => (set[r.category] = true));
  return Object.keys(set).sort();
}

// ──────────────────────────────────────────────
//  EMAIL
// ──────────────────────────────────────────────

/**
 * Sends the Weekly Summary content as a plain-text email.
 * Requires Gmail permission on first run.
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} ss
 * @param {Object} config
 */
function sendWeeklyEmail_(ss, config) {
  const sheet = ss.getSheetByName('Weekly Summary');
  if (!sheet) return;

  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return;

  let body = 'Your Weekly Review Summary\n';
  body += '================================\n\n';

  values.forEach(row => {
    if (row[0] || row[1]) {
      body += `${row[0] || ''}${row[1] !== '' && row[1] != null ? ': ' + row[1] : ''}\n`;
    } else {
      body += '\n';
    }
  });

  body += '\n\nGenerated by Calendar Review System';

  MailApp.sendEmail({
    to: config.weeklyEmailRecipient,
    subject: `Weekly Calendar Review — w/c ${getWeekKey_(new Date(), config.weekStartsOn)}`,
    body: body
  });
}

// ──────────────────────────────────────────────
//  OPTIONAL: PROGRAMMATIC TRIGGER SETUP
// ──────────────────────────────────────────────

/**
 * Creates a weekly Monday trigger for runCalendarReviewSystem.
 * Run this once manually to set up automation.
 * You can also do this through the Triggers UI in Apps Script.
 */
function createWeeklyTrigger() {
  // Remove any existing triggers for this function first
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'runCalendarReviewSystem')
    .forEach(t => ScriptApp.deleteTrigger(t));

  ScriptApp.newTrigger('runCalendarReviewSystem')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(6) // 6am
    .create();

  Logger.log('Weekly trigger created: runCalendarReviewSystem runs every Monday at 6am.');
}
