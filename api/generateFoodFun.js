/**
 * POST /api/generateFoodFun
 * Body: { tripState: object, itinerary?: object }
 *
 * Re-runs the Food & Fun specialist alone, e.g. after the client updates
 * dietary restrictions or asks for different-vibe options for one day.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateFoodFun } from "../lib/validators.js";
import { checkTripRequest, statusForError } from "../lib/requestChecks.js";
import { FOOD_FUN_PROMPT } from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, itinerary } = req.body || {};
    checkTripRequest(req.body);

    const foodFun = validateFoodFun(
      await callAgentForJson({
        system: FOOD_FUN_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary: itinerary || null }),
      })
    );

    res.status(200).json({ foodFun });
  } catch (err) {
    console.error("generateFoodFun failed:", err);
    res.status(statusForError(err)).json({
      error: err.message || "Failed to generate food & fun recommendations",
    });
  }
}
