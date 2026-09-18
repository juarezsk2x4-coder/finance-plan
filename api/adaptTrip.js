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
 * Stateless: send the current tripState + itinerary, get back a proposed
 * update. The frontend applies it to its own stored state (never silently --
 * show the changelog entry and, if needsClientDecision is true, wait for
 * approval before applying anything irreversible).
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateLogisticsUpdate, validateTripState } from "../lib/validators.js";
import { LOGISTICS_ADAPTATION_PROMPT } from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, itinerary, trigger } = req.body || {};
    if (!trigger) {
      res.status(400).json({ error: "trigger is required" });
      return;
    }
    validateTripState(tripState);

    const update = validateLogisticsUpdate(
      await callAgentForJson({
        system: LOGISTICS_ADAPTATION_PROMPT,
        userContent: JSON.stringify({ trigger, tripState, itinerary: itinerary || null }),
      })
    );

    res.status(200).json(update);
  } catch (err) {
    console.error("adaptTrip failed:", err);
    res.status(err.name === "ValidationError" ? 502 : 500).json({
      error: err.message || "Failed to process adaptation",
    });
  }
}
