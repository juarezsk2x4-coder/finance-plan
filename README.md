# Trip Planner

A multi-agent trip planner: one Orchestrator plus four specialists (Itinerary, Budget, Food & Fun,
Logistics & Adaptation), each a Claude call with its own system prompt, wired up behind a small
static frontend. Built for someone who's only free in short windows during the day -- the app does
one batch first-pass plan, then adapts to changes (weather, delays, closures) on request without
needing you to re-answer anything already settled.

## How it's structured

```
trip-changes.js                 # swaps updated days into the itinerary
index.html, style.css, app.js   # static frontend -- intake form, itinerary/budget/food&fun views,
                                 # decisions-needed panel, "something changed?" box
api/
  generateItinerary.js          # new plan, step 1: itinerary
  generateFoodFun.js            # step 2: food & fun
  generateBudget.js             # step 3: budget (also re-run when a change moves costs)
  orchestrateTrip.js            # step 4: reconcile conflicts, list decisions
  adaptTrip.js                  # logistics/adaptation: re-plan around one change
lib/
  anthropicClient.js            # Claude call + JSON parsing/validation plumbing
  prompts.js                    # the 5 system prompts (one per agent)
  requestChecks.js              # caps trip length and request size before any paid call
  validators.js                 # shape-checks every agent's JSON before it's trusted
```

No database: the app is stateless on the server. The frontend holds the current Trip State in
`localStorage` and sends the relevant slice of it with every request. That's a deliberate choice
for a single-user personal tool -- simplest possible deploy, nothing to provision. If this ever
needs to be shared across devices or people, swap `localStorage` for a real datastore (Vercel KV,
Postgres, etc) and pass a `tripId` instead of the raw state.

## Setup

1. `npm install`
2. Create a `.env` file and set `ANTHROPIC_API_KEY` (also add it in Vercel Project
   Settings -> Environment Variables for the deployed app).
3. Local dev: `npx vercel dev` (serves the static files and the `/api` functions together).
4. Deploy: push to `main` (or open a PR for a preview) -- Vercel picks up the repo automatically
   once it's linked to a project.
5. Lock the deployed app. It has no login of its own, so anyone who can open it can spend your
   Anthropic credit. In Vercel: Project Settings -> Deployment Protection -> "All Deployments"
   with Vercel Authentication (https://vercel.com/docs/deployment-protection#all-deployments).
6. Tests: `npm test` (no API key needed, no credit spent).

## Using it

1. Fill in destination, dates, party size, budget, must-dos, and any dietary/mobility constraints.
2. "Generate plan" runs the full pipeline once: itinerary, then food & fun around it, then budget,
   then the orchestrator reconciles conflicts and lists anything that actually needs your call
   (everything else it decides itself and logs as reversible).
3. When something changes mid-trip (weather, a delay, a closure, a price jump), type it into
   "Something changed?" -- the Logistics & Adaptation agent rewrites the affected days and the app
   puts them in your itinerary, with an Undo button. If the fix is irreversible or meaningfully
   more/less expensive, nothing changes until you press "Apply change".

## Extending

- **Persistence across devices**: replace the `localStorage` calls in `app.js` with calls to a
  `tripId`-keyed store, and have the `/api` functions load/save that state server-side instead of
  taking the full state in the request body.
- **Model choice per agent**: `callAgentForJson` in `lib/anthropicClient.js` defaults to
  `claude-sonnet-5` for every agent; pass a different `model` per call if you want a stronger model
  for the Orchestrator and a cheaper one for Food & Fun.
- **Real booking links**: the `source` fields in itinerary/food&fun output are free text from the
  model right now -- wire in a places/booking API if you want clickable, verified links instead.
