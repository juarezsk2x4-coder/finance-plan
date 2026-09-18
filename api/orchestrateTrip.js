/**
 * POST /api/orchestrateTrip
 * Body: { tripState: object }
 *
 * Runs the full first pass for a new trip: Itinerary -> Food & Fun -> Budget
 * -> Orchestrator reconciliation, in that order (each stage's output feeds
 * the next). Stateless: the caller (the frontend) is responsible for
 * persisting the returned state (localStorage) and sending it back on the
 * next call. Returns the merged plan plus a short decisions-needed list.
 *
 * For re-planning after a live-condition change (weather, delay, closure),
 * use /api/adaptTrip instead of re-running this whole pipeline.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import {
  validateItinerary,
  validateFoodFun,
  validateBudget,
  validateOrchestratorOutput,
  validateTripState,
} from "../lib/validators.js";
import {
  ITINERARY_PROMPT,
  FOOD_FUN_PROMPT,
  BUDGET_PROMPT,
  ORCHESTRATOR_PROMPT,
} from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState } = req.body || {};
    validateTripState(tripState);

    // 1. Itinerary first -- everything else depends on where/when things happen.
    const itinerary = validateItinerary(
      await callAgentForJson({
        system: ITINERARY_PROMPT,
        userContent: JSON.stringify({ tripState, existingItinerary: null }),
      })
    );

    // 2. Food & Fun fills the itinerary's free blocks.
    const foodFun = validateFoodFun(
      await callAgentForJson({
        system: FOOD_FUN_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary }),
      })
    );

    // 3. Budget rolls up cost line items from both.
    const budget = validateBudget(
      await callAgentForJson({
        system: BUDGET_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary, foodFun }),
      })
    );

    // 4. Orchestrator reconciles conflicts (e.g. Food & Fun picks that blow
    //    the budget) and produces the batched decisions-needed list.
    const reconciliation = validateOrchestratorOutput(
      await callAgentForJson({
        system: ORCHESTRATOR_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary, foodFun, budget }),
      })
    );

    res.status(200).json({
      tripState: reconciliation.tripState,
      itinerary,
      foodFun,
      budget,
      conflicts: reconciliation.conflicts,
      decisionsNeeded: reconciliation.decisionsNeeded,
      changelog: reconciliation.changelog,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("orchestrateTrip failed:", err);
    res.status(err.name === "ValidationError" ? 502 : 500).json({
      error: err.message || "Failed to orchestrate trip plan",
    });
  }
}
