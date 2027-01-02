/**
 * Checks on what the browser sends, run BEFORE any paid Claude call. They cap
 * what a single request can cost; they are not a login. Keeping strangers out
 * is the job of Vercel's Deployment Protection setting (see README).
 */

import { validateItinerary, validateTripState } from "./validators.js";

export const MAX_TRIP_DAYS = 21;
export const MAX_REQUEST_CHARS = 200_000;
export const MAX_TRIGGER_CHARS = 1_000;

class InputError extends Error {
  constructor(message) {
    super(message);
    this.name = "InputError";
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Throws InputError unless `body` holds a usable, reasonably sized trip. */
export function checkTripRequest(body) {
  try {
    validateTripState(body?.tripState);
  } catch (err) {
    throw new InputError(err.message);
  }

  const { start, end } = body.tripState.dates;
  const days = (Date.parse(end) - Date.parse(start)) / DAY_MS + 1;
  if (!Number.isFinite(days)) throw new InputError("The start and end dates must be valid dates.");
  if (days < 1) throw new InputError("The end date is before the start date.");
  if (days > MAX_TRIP_DAYS) {
    throw new InputError(`Trips can be up to ${MAX_TRIP_DAYS} days. Split a longer trip into parts.`);
  }
  if (JSON.stringify(body).length > MAX_REQUEST_CHARS) {
    throw new InputError("This trip has too much text to process. Shorten the must-dos or constraints.");
  }
}

/** Throws InputError unless `itinerary` is one this app produced. */
export function checkItinerary(itinerary) {
  try {
    validateItinerary(itinerary);
  } catch (err) {
    throw new InputError(err.message);
  }
}

/** Throws InputError unless `trigger` is a short, non-empty description. */
export function checkTrigger(trigger) {
  if (typeof trigger !== "string" || !trigger.trim()) throw new InputError("trigger is required");
  if (trigger.length > MAX_TRIGGER_CHARS) {
    throw new InputError(`Describe the change in under ${MAX_TRIGGER_CHARS} characters.`);
  }
}

/** 400: the request was wrong. 502: Claude's reply was unusable. 500: anything else. */
export function statusForError(err) {
  if (err.name === "InputError") return 400;
  if (err.name === "ValidationError") return 502;
  return 500;
}
