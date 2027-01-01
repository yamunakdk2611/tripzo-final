import assert from "node:assert/strict";
import test from "node:test";

import { hasCapacity, rankFlightTimes } from "./flightSearchRules.js";

const flight = (id, dep) => ({ id, dep });

test("requested-time results sort by absolute difference and retain actual departure times", () => {
  const results = rankFlightTimes(
    [flight(4, "15:00"), flight(3, "14:30"), flight(2, "14:00"), flight(1, "13:30")],
    "13:45",
    120,
  );

  assert.deepEqual(results.map((item) => item.id), [1, 2, 3, 4]);
  assert.deepEqual(results.map((item) => item.dep), ["13:30", "14:00", "14:30", "15:00"]);
  assert.deepEqual(results.map((item) => item.departureTimeDifferenceMinutes), [-15, 15, 45, 75]);
});

test("requested-time results keep flights outside two hours and rank the closest first", () => {
  const results = rankFlightTimes(
    [flight(1, "11:44"), flight(2, "11:45"), flight(3, "15:45"), flight(4, "15:46")],
    "13:45",
  );

  assert.deepEqual(results.map((item) => item.id), [2, 3, 1, 4]);
});

test("equal time differences put the earlier flight first", () => {
  const results = rankFlightTimes([flight(2, "14:00"), flight(1, "13:30")], "13:45");

  assert.deepEqual(results.map((item) => item.id), [1, 2]);
});

test("Any Time keeps every flight and sorts by departure time", () => {
  const results = rankFlightTimes([flight(3, "17:10"), flight(1, "06:30"), flight(2, "12:05")]);

  assert.deepEqual(results.map((item) => item.id), [1, 2, 3]);
  assert.ok(results.every((item) => item.departureTimeDifferenceMinutes === null));
});

test("a configured seat allocation must fit the seated party; unknown capacity is not bookable", () => {
  assert.equal(hasCapacity(1, 2), false);
  assert.equal(hasCapacity(2, 2), true);
  assert.equal(hasCapacity(0, 1), false);
  assert.equal(hasCapacity(null, 1), false);
  assert.equal(hasCapacity(undefined, 1), false);
});
