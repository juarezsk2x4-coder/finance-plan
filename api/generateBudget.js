/**
 * POST /api/generateBudget
 * Body: { tripState: object, itinerary?: object, foodFun?: object }
 *
 * Re-runs the Budget specialist alone, e.g. after the client raises/lowers
 * the budget ceiling.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateBudget, validateTripState } from "../lib/validators.js";
import { BUDGET_PROMPT } from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, itinerary, foodFun } = req.body || {};
    validateTripState(tripState);

    const budget = validateBudget(
      await callAgentForJson({
        system: BUDGET_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary: itinerary || null, foodFun: foodFun || null }),
      })
    );

    res.status(200).json({ budget });
  } catch (err) {
    console.error("generateBudget failed:", err);
    res.status(err.name === "ValidationError" ? 502 : 500).json({
      error: err.message || "Failed to generate budget",
    });
  }
}
