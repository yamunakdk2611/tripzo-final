import pool from "../db.js";
import HttpError from "../utils/HttpError.js";

const parseOperatingDays = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const days = JSON.parse(value);
    return Array.isArray(days) ? days : [];
  } catch {
    return [];
  }
};

const mapFlight = (row) => ({
  id: row.id,
  airlineId: row.airlineId,
  airline: row.airline,
  flightNumber: row.flightNumber,
  departureAirportId: row.departureAirportId,
  arrivalAirportId: row.arrivalAirportId,
  fromCode: row.fromCode,
  fromAirport: row.fromAirport,
  fromCity: row.fromCity,
  toCode: row.toCode,
  toAirport: row.toAirport,
  toCity: row.toCity,
  departureAt: row.departureAt,
  arrivalAt: row.arrivalAt,
  price: row.price == null ? null : Number(row.price),
  currency: row.currency || "NPR",
  fareStatus: row.fareStatus || null,
  scheduleStatus: row.scheduleStatus,
  operatingDays: parseOperatingDays(row.operatingDays),
  effectiveUntil: row.effectiveUntil,
  scope: row.fromCountry === "NP" && row.toCountry === "NP" ? "domestic" : "international",
  dataSource: row.dataSource,
  sourceUrl: row.sourceUrl,
  sourceCheckedOn: row.sourceCheckedOn,
  publishedFares: Number(row.publishedFares || 0),
  aircraft: row.aircraft,
  baggageKg: row.baggageKg,
  cabinBaggageKg: row.cabinBaggageKg,
  seatCapacity: row.seatCapacity,
  seatRows: row.seatRows,
  seatColumns: row.seatColumns,
});

const optionalInt = (value, min, max, label) => {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new HttpError(400, `${label} must be a whole number from ${min} to ${max}.`);
  return number;
};

const Admin = {
  async flights() {
    const [rows] = await pool.execute(
      `SELECT fs.id, fs.airline_id AS airlineId, al.airline_name AS airline,
              fs.flight_number AS flightNumber,
              fs.schedule_status AS scheduleStatus,
              fs.operating_days AS operatingDays,
              fs.departure_airport_id AS departureAirportId,
              fs.arrival_airport_id AS arrivalAirportId,
              dep.iata_code AS fromCode, dep.airport_name AS fromAirport, dep.city AS fromCity,
              arr.iata_code AS toCode, arr.airport_name AS toAirport, arr.city AS toCity,
              dep.country_code AS fromCountry, arr.country_code AS toCountry,
              DATE_FORMAT(fs.departure_at, '%Y-%m-%dT%H:%i') AS departureAt,
              DATE_FORMAT(fs.arrival_at, '%Y-%m-%dT%H:%i') AS arrivalAt,
              DATE_FORMAT(fs.effective_until, '%Y-%m-%d') AS effectiveUntil,
              fs.data_source AS dataSource, fs.source_url AS sourceUrl, DATE_FORMAT(fs.source_checked_on, '%Y-%m-%d') AS sourceCheckedOn,
              (SELECT f2.amount FROM fares f2 WHERE f2.flight_schedule_id = fs.id
                 AND f2.fare_status IN ('published', 'unverified')
               ORDER BY (f2.fare_status = 'published') DESC, f2.amount ASC, f2.id ASC LIMIT 1) AS price,
              (SELECT f2.currency FROM fares f2 WHERE f2.flight_schedule_id = fs.id
                 AND f2.fare_status IN ('published', 'unverified')
               ORDER BY (f2.fare_status = 'published') DESC, f2.amount ASC, f2.id ASC LIMIT 1) AS currency,
              (SELECT f2.fare_status FROM fares f2 WHERE f2.flight_schedule_id = fs.id
                 AND f2.fare_status IN ('published', 'unverified')
               ORDER BY (f2.fare_status = 'published') DESC, f2.amount ASC, f2.id ASC LIMIT 1) AS fareStatus,
              (SELECT COUNT(*) FROM fares fc WHERE fc.flight_schedule_id = fs.id AND fc.fare_status = 'published') AS publishedFares,
              fs.aircraft, fs.baggage_kg AS baggageKg, fs.cabin_baggage_kg AS cabinBaggageKg, fs.seat_capacity AS seatCapacity,
              fs.seat_rows AS seatRows, fs.seat_columns AS seatColumns
       FROM flight_schedules fs
       JOIN airlines al ON al.id = fs.airline_id
       JOIN airports dep ON dep.id = fs.departure_airport_id
       JOIN airports arr ON arr.id = fs.arrival_airport_id
       ORDER BY fs.departure_at DESC LIMIT 500`,
    );
    return rows.map(mapFlight);
  },

  async flight(id) {
    const rows = await this.flights();
    const flight = rows.find((row) => Number(row.id) === Number(id));
    if (!flight) throw new HttpError(404, "Flight schedule not found.");
    return flight;
  },

  /**
   * Saves a schedule: the first flight's local departure/arrival, how long it runs and on which weekdays.
   * Schedules carry no price; fares are added separately under Fares.
   */
  async saveFlight(input, id = null) {
    const airlineId = Number(input.airlineId);
    const departureAirportId = Number(input.departureAirportId);
    const arrivalAirportId = Number(input.arrivalAirportId);
    const localDateTime = (value) => {
      const text = String(value || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(text)) return null;
      const iso = text.length === 16 ? `${text}:00` : text;
      const parsed = new Date(`${iso}Z`);
      return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 19) === `${iso.slice(0, 10)}T${iso.slice(11)}`
        ? iso.replace("T", " ")
        : null;
    };
    const isDate = (value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().startsWith(value);
    };
    const departure = localDateTime(input.departureAt);
    const arrival = localDateTime(input.arrivalAt);
    const flightNumber = String(input.flightNumber || "").trim().toUpperCase();
    const scheduleStatus = String(input.scheduleStatus || "scheduled");
    const validDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    if (![airlineId, departureAirportId, arrivalAirportId].every(Number.isSafeInteger) || departureAirportId === arrivalAirportId) {
      throw new HttpError(400, "Choose an airline and two different airports.");
    }
    if (!/^[A-Z0-9][A-Z0-9-]{1,14}$/.test(flightNumber)) throw new HttpError(400, "Enter a valid flight number, such as U4-601.");
    if (!departure || !arrival || arrival <= departure) throw new HttpError(400, "Enter the first departure, and an arrival after it (local airport times).");
    if (!["scheduled", "cancelled", "completed"].includes(scheduleStatus)) throw new HttpError(400, "Choose a valid schedule status.");

    const effectiveFrom = departure.slice(0, 10);
    const effectiveUntilInput = String(input.effectiveUntil || "").trim();
    const effectiveUntil = effectiveUntilInput || null;
    if (effectiveUntil && (!isDate(effectiveUntil) || effectiveUntil < effectiveFrom)) {
      throw new HttpError(400, "“Runs until” must be a valid date on or after the first departure date.");
    }
    const operatingDays = Array.isArray(input.operatingDays) && input.operatingDays.length ? [...new Set(input.operatingDays)] : validDays;
    if (operatingDays.some((day) => !validDays.includes(day))) throw new HttpError(400, "Choose valid operating days.");

    const dataSource = String(input.dataSource || "").trim().slice(0, 255) || "Tripzo admin";
    const sourceUrl = String(input.sourceUrl || "").trim() || null;
    if (sourceUrl && (sourceUrl.length > 1000 || !/^https:\/\/[^\s]+$/.test(sourceUrl))) throw new HttpError(400, "The source link must be an https:// address.");
    const sourceCheckedOn = String(input.sourceCheckedOn || "").trim() || null;
    if (sourceCheckedOn && !isDate(sourceCheckedOn)) throw new HttpError(400, "Enter a valid date for when the source was checked.");
    if (sourceCheckedOn && !sourceUrl) throw new HttpError(400, "Add the source link that was checked.");

    const seatColumns = String(input.seatColumns || "").trim().toUpperCase() || null;
    if (seatColumns && !/^[A-K]{1,4}(-[A-K]{1,4}){0,2}$/.test(seatColumns)) throw new HttpError(400, "Seat layout must look like AB-CD (letters, a dash for each aisle).");
    const seatCapacity = optionalInt(input.seatCapacity, 1, 900, "Seat capacity");
    if (scheduleStatus === "scheduled" && seatCapacity === null) throw new HttpError(400, "Seat capacity is required for an active flight schedule.");
    const details = [
      String(input.aircraft || "").trim().slice(0, 80) || null,
      optionalInt(input.baggageKg, 0, 100, "Checked baggage"),
      optionalInt(input.cabinBaggageKg, 0, 30, "Cabin baggage"),
      seatCapacity,
      optionalInt(input.seatRows, 1, 99, "Seat rows"),
      seatColumns,
    ];
    if ((details[4] === null) !== (seatColumns === null)) throw new HttpError(400, "Enter both seat rows and the seat layout, or neither.");

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [refRows] = await connection.execute(
        `SELECT (SELECT COUNT(*) FROM airlines WHERE id = ? AND is_active = TRUE) AS airlineOk,
                (SELECT COUNT(*) FROM airports WHERE id = ? AND is_active = TRUE) AS depOk,
                (SELECT COUNT(*) FROM airports WHERE id = ? AND is_active = TRUE) AS arrOk`,
        [airlineId, departureAirportId, arrivalAirportId],
      );
      if (!Number(refRows[0].airlineOk) || !Number(refRows[0].depOk) || !Number(refRows[0].arrOk)) throw new HttpError(400, "Select an active airline and two active airports.");
      const values = [
        airlineId, departureAirportId, arrivalAirportId, flightNumber, departure, arrival, effectiveFrom, effectiveUntil,
        JSON.stringify(operatingDays), scheduleStatus, dataSource, sourceUrl, sourceCheckedOn, ...details,
      ];
      let scheduleId = id;
      if (id) {
        const [result] = await connection.execute(
          `UPDATE flight_schedules SET airline_id = ?, departure_airport_id = ?, arrival_airport_id = ?,
           flight_number = ?, departure_at = ?, arrival_at = ?, effective_from = ?, effective_until = ?,
           operating_days = ?, schedule_status = ?, data_source = ?, source_url = ?, source_checked_on = ?,
           aircraft = ?, baggage_kg = ?, cabin_baggage_kg = ?, seat_capacity = ?, seat_rows = ?, seat_columns = ?
           WHERE id = ?`,
          [...values, id],
        );
        if (!result.affectedRows) throw new HttpError(404, "Flight schedule not found.");
      } else {
        const [result] = await connection.execute(
          `INSERT INTO flight_schedules (airline_id, departure_airport_id, arrival_airport_id, flight_number, departure_at, arrival_at,
           effective_from, effective_until, operating_days, schedule_status, data_source, source_url, source_checked_on,
           aircraft, baggage_kg, cabin_baggage_kg, seat_capacity, seat_rows, seat_columns)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values,
        );
        scheduleId = result.insertId;
      }
      await connection.commit();
      return scheduleId;
    } catch (error) {
      await connection.rollback();
      if (error.code === "ER_ROW_IS_REFERENCED_2") throw new HttpError(409, "This schedule is referenced by a booking and cannot be changed.");
      throw error;
    } finally {
      connection.release();
    }
  },

  async deleteFlight(id) {
    const [result] = await pool.execute("UPDATE flight_schedules SET schedule_status = 'cancelled' WHERE id = ? AND schedule_status <> 'cancelled'", [id]);
    if (!result.affectedRows) throw new HttpError(404, "Flight schedule not found.");
  },
};

export default Admin;
