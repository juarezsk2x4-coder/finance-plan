/**
 * POST /api/orchestrateTrip
 * Body: { tripState: object, itinerary: object, foodFun: object, budget: object }
 *
 * Last step of a new plan: reconciles conflicts between the specialists (e.g.
 * Food & Fun picks that blow the budget) and lists what needs the client's
 * decision. The frontend calls generateItinerary, generateFoodFun and
 * generateBudget first, one request each: a Vercel function is stopped after
 * 300 seconds on the Hobby plan, and four Claude calls in one request could
 * pass that on a long trip.
 */

import { callAgentForJson } from "../lib/anthropicClient.js";
import { validateOrchestratorOutput } from "../lib/validators.js";
import { checkTripRequest, statusForError } from "../lib/requestChecks.js";
import { ORCHESTRATOR_PROMPT } from "../lib/prompts.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { tripState, itinerary, foodFun, budget } = req.body || {};
    checkTripRequest(req.body);

    const reconciliation = validateOrchestratorOutput(
      await callAgentForJson({
        system: ORCHESTRATOR_PROMPT,
        userContent: JSON.stringify({ tripState, itinerary, foodFun, budget }),
      })
    );

    res.status(200).json({
      tripState: reconciliation.tripState,
      conflicts: reconciliation.conflicts,
      decisionsNeeded: reconciliation.decisionsNeeded,
      changelog: reconciliation.changelog,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("orchestrateTrip failed:", err);
    res.status(statusForError(err)).json({
      error: err.message || "Failed to orchestrate trip plan",
    });
  }
}
