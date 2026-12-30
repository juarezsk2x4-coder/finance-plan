/**
 * POST /api/generateItinerary
 * Body: { tripState: object, existingItinerary?: object }
 *
 * Re-runs the Itinerary specialist alone, e.g. after the client edits
 * must-dos or dates without wanting a full re-plan of budget/food.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateItinerary } from "../lib/validators.js";
import { checkTripRequest, statusForError } from "../lib/requestChecks.js";
import { ITINERARY_PROMPT } from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, existingItinerary } = req.body || {};
    checkTripRequest(req.body);

    const itinerary = validateItinerary(
      await callAgentForJson({
        system: ITINERARY_PROMPT,
        userContent: JSON.stringify({ tripState, existingItinerary: existingItinerary || null }),
      })
    );

    res.status(200).json({ itinerary });
  } catch (err) {
    console.error("generateItinerary failed:", err);
    res.status(statusForError(err)).json({
      error: err.message || "Failed to generate itinerary",
    });
  }
}
