/**
 * Lightweight shape validators for each agent's JSON output: catch a
 * malformed/incomplete model response BEFORE it reaches the frontend, with
 * a specific error message rather than a generic crash.
 *
 * Deliberately dependency-free (no zod/ajv) so there's nothing extra to
 * install. Swap for zod/ajv later if the schemas grow more complex.
 */

class ValidationError extends Error {
  constructor(message, details) {
    super(message);
    this.name = "ValidationError";
    this.details = details;
  }
}

function assert(condition, message, details) {
  if (!condition) throw new ValidationError(message, details);
}

function isString(v) {
  return typeof v === "string";
}
function isNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}
function isArray(v) {
  return Array.isArray(v);
}

export function validateTripState(data) {
  assert(data && typeof data === "object", "tripState must be an object");
  assert(isString(data.destination), "tripState.destination must be a string");
  assert(data.dates && isString(data.dates.start) && isString(data.dates.end), "tripState.dates.start/end must be strings");
  assert(isNumber(data.partySize), "tripState.partySize must be a number");
  assert(isNumber(data.budgetCeiling), "tripState.budgetCeiling must be a number");
  assert(isString(data.currency), "tripState.currency must be a string");
  assert(isArray(data.mustDos), "tripState.mustDos must be an array");
  assert(isArray(data.constraints), "tripState.constraints must be an array");
  return data;
}

export function validateOrchestratorOutput(data) {
  assert(data && typeof data === "object", "orchestrator output must be an object");
  validateTripState(data.tripState);
  assert(isArray(data.conflicts), "conflicts must be an array");
  assert(isArray(data.decisionsNeeded), "decisionsNeeded must be an array");
  data.decisionsNeeded.forEach((d, i) =>
    assert(isString(d.question) && isString(d.recommendation) && isString(d.default), `decisionsNeeded[${i}] is missing question/recommendation/default`)
  );
  assert(isArray(data.changelog), "changelog must be an array");
  return data;
}

export function validateItinerary(data) {
  assert(data && typeof data === "object", "itinerary output must be an object");
  assert(isArray(data.days), "itinerary.days must be an array");
  data.days.forEach((day, i) => {
    assert(isString(day.date), `days[${i}].date must be a string`);
    assert(isArray(day.blocks), `days[${i}].blocks must be an array`);
    day.blocks.forEach((b, j) => {
      assert(isString(b.time), `days[${i}].blocks[${j}].time must be a string`);
      assert(isString(b.activity), `days[${i}].blocks[${j}].activity must be a string`);
      assert(isNumber(b.estCost), `days[${i}].blocks[${j}].estCost must be a number`);
      assert(
        ["not_needed", "needs_booking", "booked"].includes(b.bookingStatus),
        `days[${i}].blocks[${j}].bookingStatus must be one of not_needed/needs_booking/booked`
      );
    });
  });
  return data;
}

export function validateBudget(data) {
  assert(data && typeof data === "object", "budget output must be an object");
  assert(isString(data.currency), "budget.currency must be a string");
  assert(isArray(data.categories), "budget.categories must be an array");
  data.categories.forEach((c, i) => {
    assert(isString(c.name), `categories[${i}].name must be a string`);
    assert(isNumber(c.planned), `categories[${i}].planned must be a number`);
    assert(isNumber(c.actual), `categories[${i}].actual must be a number`);
    assert(isNumber(c.remaining), `categories[${i}].remaining must be a number`);
  });
  assert(isNumber(data.totalPlanned), "budget.totalPlanned must be a number");
  assert(isNumber(data.totalCeiling), "budget.totalCeiling must be a number");
  assert(typeof data.overBudget === "boolean", "budget.overBudget must be a boolean");
  assert(isArray(data.overageOptions), "budget.overageOptions must be an array");
  return data;
}

export function validateFoodFun(data) {
  assert(data && typeof data === "object", "foodFun output must be an object");
  assert(isArray(data.recommendations), "foodFun.recommendations must be an array");
  data.recommendations.forEach((r, i) => {
    assert(isString(r.day), `recommendations[${i}].day must be a string`);
    assert(isString(r.slot), `recommendations[${i}].slot must be a string`);
    assert(isArray(r.options) && r.options.length >= 1, `recommendations[${i}].options must be a non-empty array`);
    r.options.forEach((o, j) => {
      assert(isString(o.name), `recommendations[${i}].options[${j}].name must be a string`);
      assert(
        ["restaurant", "activity", "nightlife"].includes(o.type),
        `recommendations[${i}].options[${j}].type must be restaurant/activity/nightlife`
      );
      assert(isNumber(o.estCost), `recommendations[${i}].options[${j}].estCost must be a number`);
    });
  });
  return data;
}

/** `itinerary` is the plan being changed: every updated day must replace one of its days. */
export function validateLogisticsUpdate(data, itinerary) {
  assert(data && typeof data === "object", "logistics output must be an object");
  assert(isString(data.trigger), "logistics.trigger must be a string");
  assert(isArray(data.affected), "logistics.affected must be an array");
  assert(isArray(data.proposedChanges), "logistics.proposedChanges must be an array");
  assert(isString(data.changelogEntry), "logistics.changelogEntry must be a string");
  assert(typeof data.needsClientDecision === "boolean", "logistics.needsClientDecision must be a boolean");
  validateItinerary({ days: data.updatedDays });
  const knownDates = new Set(itinerary.days.map((day) => day.date));
  data.updatedDays.forEach((day, i) =>
    assert(knownDates.has(day.date), `logistics.updatedDays[${i}].date "${day.date}" is not a day in the itinerary`)
  );
  return data;
}

export { ValidationError };
