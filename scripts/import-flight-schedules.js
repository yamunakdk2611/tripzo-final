// Imports published flight schedules (CAAN or airline timetables) from a CSV file.
//
//   npm run flights:import -- path/to/schedules.csv            check the file and show what would change
//   npm run flights:import -- path/to/schedules.csv --apply    write it, all rows or none
//
// Schedules only: this never creates or changes fares, and a schedule is not a price or seat availability.
// Airlines and airports must already exist and be active (add them in the admin panel first).
// A row updates the schedule with the same airline, flight number, route and "valid_from" date; otherwise
// it adds a new one. The columns are described in README.md; scripts/flight-schedules.template.csv has the header.
import { readFile } from "node:fs/promises";
import pool from "./db.js";

const COLUMNS = [
  "airline_iata", "flight_number", "from_iata", "to_iata", "departure_time", "arrival_time", "arrival_day_offset",
  "valid_from", "valid_until", "operating_days", "aircraft", "status", "data_source", "source_url", "checked_on",
];
const DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

function operatingDays(value) {
  const text = value.trim().toLowerCase();
  if (text === "daily") return Object.values(DAYS);
  const days = text.split(/[\s;/|]+/).filter(Boolean).map((day) => DAYS[day.slice(0, 3)]);
  if (!days.length || days.some((day) => !day)) return null;
  return [...new Set(days)];
}

function weekday(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/** The first date on or after `from` that the schedule operates, or null if none before `until`. */
function firstOperatingDate(from, until, days) {
  const lastDate = until || new Date(Date.parse(`${from}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  for (let time = Date.parse(`${from}T00:00:00Z`); time <= Date.parse(`${lastDate}T00:00:00Z`); time += 86400000) {
    const date = new Date(time).toISOString().slice(0, 10);
    if (days.includes(weekday(date))) return date;
  }
  return null;
}

function validateRow(record, line) {
  const errors = [];
  const value = (key) => String(record[key] ?? "").trim();
  const airline = value("airline_iata").toUpperCase();
  const flightNumber = value("flight_number").toUpperCase().replace(/\s+/g, "-");
  const from = value("from_iata").toUpperCase();
  const to = value("to_iata").toUpperCase();
  const dayOffset = value("arrival_day_offset") === "" ? 0 : Number(value("arrival_day_offset"));
  const days = operatingDays(value("operating_days"));
  const status = (value("status") || "scheduled").toLowerCase();
  const sourceUrl = value("source_url");

  if (!/^[A-Z0-9]{2}$/.test(airline)) errors.push("airline_iata must be a two-character IATA code");
  if (!/^[A-Z0-9][A-Z0-9-]{1,14}$/.test(flightNumber)) errors.push("flight_number is not valid");
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to) errors.push("from_iata and to_iata must be two different airport codes");
  if (!isTime(value("departure_time")) || !isTime(value("arrival_time"))) errors.push("times must be HH:MM (24-hour, local to each airport)");
  if (![0, 1, 2].includes(dayOffset)) errors.push("arrival_day_offset must be 0, 1 or 2");
  const validFrom = value("valid_from");
  const validUntil = value("valid_until");
  if (!isDate(validFrom) || (validUntil && (!isDate(validUntil) || validUntil < validFrom))) {
    errors.push("valid_from must be a date (YYYY-MM-DD); valid_until is optional and must be on or after valid_from when provided");
  }
  if (!days) errors.push('operating_days must be "Daily" or day names such as "Mon Wed Fri"');
  if (!["scheduled", "cancelled"].includes(status)) errors.push("status must be scheduled or cancelled");
  if (!value("data_source")) errors.push("data_source is required (who published the schedule)");
  if (!/^https:\/\/\S+$/.test(sourceUrl)) errors.push("source_url must be the https:// address of the published schedule");
  if (!isDate(value("checked_on"))) errors.push("checked_on must be the date (YYYY-MM-DD) the source was checked");

  if (errors.length) return { line, errors };
  const firstDate = firstOperatingDate(validFrom, validUntil, days);
  if (!firstDate) return { line, errors: ["the schedule has no operating day between valid_from and valid_until"] };
  if (!dayOffset && value("arrival_time") <= value("departure_time")) {
    return { line, errors: ["arrival_time is not after departure_time; set arrival_day_offset for an overnight arrival"] };
  }
  const arrivalDate = new Date(Date.parse(`${firstDate}T00:00:00Z`) + dayOffset * 86400000).toISOString().slice(0, 10);
  return {
    line,
    airline,
    flightNumber,
    from,
    to,
    departureAt: `${firstDate} ${value("departure_time")}:00`,
    arrivalAt: `${arrivalDate} ${value("arrival_time")}:00`,
    validFrom,
    validUntil: validUntil || null,
    days,
    aircraft: value("aircraft").slice(0, 80) || null,
    status,
    dataSource: value("data_source").slice(0, 255),
    sourceUrl: sourceUrl.slice(0, 1000),
    checkedOn: value("checked_on"),
  };
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("Give the CSV file: npm run flights:import -- schedules.csv [--apply]");

  const [header, ...body] = parseCsv(await readFile(file, "utf8"));
  const names = (header || []).map((name) => name.trim().toLowerCase());
  const missing = COLUMNS.filter((column) => !names.includes(column));
  if (missing.length) throw new Error(`The CSV is missing columns: ${missing.join(", ")}`);
  if (!body.length) throw new Error("The CSV has no schedule rows.");

  const rows = body.map((cells, index) => validateRow(Object.fromEntries(names.map((name, i) => [name, cells[i]])), index + 2));
  const [airlines] = await pool.query("SELECT id, iata_code AS code FROM airlines WHERE is_active = 1");
  const [airports] = await pool.query("SELECT id, iata_code AS code FROM airports WHERE is_active = 1");
  const airlineId = new Map(airlines.map((row) => [row.code, row.id]));
  const airportId = new Map(airports.map((row) => [row.code, row.id]));
  for (const row of rows) {
    if (row.errors) continue;
    const errors = [];
    if (!airlineId.has(row.airline)) errors.push(`airline ${row.airline} is not an active airline in Tripzo`);
    if (!airportId.has(row.from)) errors.push(`airport ${row.from} is not an active airport in Tripzo`);
    if (!airportId.has(row.to)) errors.push(`airport ${row.to} is not an active airport in Tripzo`);
    if (errors.length) row.errors = errors;
  }
  const seen = new Set();
  for (const row of rows) {
    if (row.errors) continue;
    const key = [row.airline, row.flightNumber, row.from, row.to, row.validFrom].join("|");
    if (seen.has(key)) row.errors = ["duplicates an earlier row (same airline, flight, route and valid_from)"];
    seen.add(key);
  }

  const invalid = rows.filter((row) => row.errors);
  if (invalid.length) {
    for (const row of invalid) console.error(`Line ${row.line}: ${row.errors.join("; ")}`);
    throw new Error(`${invalid.length} of ${rows.length} rows are invalid. Nothing was imported.`);
  }

  const connection = await pool.getConnection();
  let added = 0;
  let updated = 0;
  try {
    await connection.beginTransaction();
    for (const row of rows) {
      const ids = [airlineId.get(row.airline), airportId.get(row.from), airportId.get(row.to)];
      const values = [
        row.departureAt, row.arrivalAt, row.validFrom, row.validUntil, JSON.stringify(row.days), row.status, row.aircraft,
        row.dataSource, row.sourceUrl, row.checkedOn,
      ];
      const [existing] = await connection.execute(
        `SELECT id FROM flight_schedules
         WHERE airline_id = ? AND flight_number = ? AND departure_airport_id = ? AND arrival_airport_id = ?
           AND COALESCE(effective_from, DATE(departure_at)) = ?
         ORDER BY id LIMIT 1 FOR UPDATE`,
        [ids[0], row.flightNumber, ids[1], ids[2], row.validFrom],
      );
      if (existing.length) {
        await connection.execute(
          `UPDATE flight_schedules SET departure_at = ?, arrival_at = ?, effective_from = ?, effective_until = ?, operating_days = ?,
             schedule_status = ?, aircraft = COALESCE(?, aircraft), data_source = ?, source_url = ?, source_checked_on = ?
           WHERE id = ?`,
          [...values, existing[0].id],
        );
        updated += 1;
      } else {
        await connection.execute(
          `INSERT INTO flight_schedules (airline_id, flight_number, departure_airport_id, arrival_airport_id, departure_at, arrival_at,
             effective_from, effective_until, operating_days, schedule_status, aircraft, data_source, source_url, source_checked_on)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [ids[0], row.flightNumber, ids[1], ids[2], ...values],
        );
        added += 1;
      }
    }
    if (apply) {
      await connection.commit();
      console.log(`Imported ${rows.length} schedules: ${added} added, ${updated} updated. No fares were changed.`);
    } else {
      await connection.rollback();
      console.log(`Check passed: ${added} schedules would be added and ${updated} updated. Nothing was written; re-run with --apply.`);
    }
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

try {
  await main();
} catch (error) {
  console.error(error.code ? `${error.code} ${error.sqlMessage || ""}`.trim() : error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
