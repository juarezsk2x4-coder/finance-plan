/**
 * POST /api/adaptTrip
 * Body: { tripState: object, itinerary: object, trigger: string }
 *
 * Logistics & Adaptation specialist. Call this whenever a live condition
 * changes -- a weather forecast, a flight delay, a venue closure, a price
 * jump -- and it decides what in the existing plan needs to move, without
 * re-running the whole pipeline. `trigger` is a short plain-language
 * description, e.g. "Rain forecast for Tuesday afternoon in Lisbon" or
 * "TAP flight LA8084 delayed 3 hours, arrival now 11:40pm".
 *
 * Stateless: send the current tripState + itinerary, get back an update whose
 * `updatedDays` holds the full new version of each day that changes. The
 * frontend swaps those days into its stored itinerary -- straight away, or
 * after the client approves when needsClientDecision is true.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateLogisticsUpdate } from "../lib/validators.js";
import { checkTripRequest, checkTrigger, checkItinerary, statusForError } from "../lib/requestChecks.js";
import { LOGISTICS_ADAPTATION_PROMPT } from "../lib/prompts.js";
import { losesBooking } from "../trip-changes.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, itinerary, trigger } = req.body || {};
    checkTrigger(trigger);
    checkTripRequest(req.body);
    checkItinerary(itinerary);

    const update = validateLogisticsUpdate(
      await callAgentForJson({
        system: LOGISTICS_ADAPTATION_PROMPT,
        userContent: JSON.stringify({ trigger, tripState, itinerary }),
      }),
      itinerary
    );

    // The prompt asks for this too, but a paid booking shouldn't hang on the model remembering.
    if (losesBooking(itinerary, update.updatedDays)) update.needsClientDecision = true;

    res.status(200).json(update);
  } catch (err) {
    console.error("adaptTrip failed:", err);
    res.status(statusForError(err)).json({
      error: err.message || "Failed to process adaptation",
    });
  }
}
