/**
 * POST /api/generateBudget
 * Body: { tripState: object, itinerary?: object, foodFun?: object }
 *
 * Re-runs the Budget specialist alone, e.g. after the client raises/lowers
 * the budget ceiling.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateBudget } from "../lib/validators.js";
import { checkTripRequest, statusForError } from "../lib/requestChecks.js";
import { BUDGET_PROMPT } from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, itinerary, foodFun } = req.body || {};
    checkTripRequest(req.body);

    const budget = validateBudget(
      await callAgentForJson({
        system: BUDGET_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary: itinerary || null, foodFun: foodFun || null }),
      })
    );

    res.status(200).json({ budget });
  } catch (err) {
    console.error("generateBudget failed:", err);
    res.status(statusForError(err)).json({
      error: err.message || "Failed to generate budget",
    });
  }
}
