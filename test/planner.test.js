/**
 * Runs the real API routes and the real Anthropic SDK against a local stand-in
 * for the Claude API, so no key is needed and no credit is spent.
 */

import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { applyUpdatedDays, itineraryCost } from "../trip-changes.js";

let reply; // what the stand-in answers next: { json, stopReason }
let requests; // bodies it received
let server;
let adaptTrip;
let generateItinerary;

before(async () => {
  server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(JSON.parse(body));

    const events = [
      { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "test", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig" } },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: JSON.stringify(reply.json) } },
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: reply.stopReason ?? "end_turn", stop_sequence: null }, usage: { output_tokens: 10 } },
      { type: "message_stop" },
    ];
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.ANTHROPIC_API_KEY = "test";
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;
  ({ default: adaptTrip } = await import("../api/adaptTrip.js"));
  ({ default: generateItinerary } = await import("../api/generateItinerary.js"));
});

after(() => server.close());
beforeEach((t) => {
  requests = [];
  t.mock?.method(console, "error", () => {});
});

async function post(handler, body) {
  const result = {};
  const res = {
    status(code) {
      result.status = code;
      return this;
    },
    json(data) {
      result.body = data;
    },
  };
  await handler({ method: "POST", body }, res);
  return result;
}

const block = (activity, extra = {}) => ({ time: "10:00", activity, estCost: 20, bookingStatus: "not_needed", ...extra });
const tripState = {
  destination: "Lisbon",
  dates: { start: "2027-05-01", end: "2027-05-02" },
  partySize: 2,
  budgetCeiling: 1000,
  currency: "EUR",
  mustDos: [],
  constraints: [],
};
const itinerary = {
  days: [
    { date: "2027-05-01", blocks: [block("Beach"), block("Fado show", { time: "21:00", bookingStatus: "booked" })] },
    { date: "2027-05-02", blocks: [block("Sintra")] },
  ],
  flags: [],
};
const update = (updatedDays) => ({
  trigger: "Rain",
  affected: [],
  proposedChanges: [],
  updatedDays,
  changelogEntry: "Beach swapped for the aquarium",
  needsClientDecision: false,
  decisionPrompt: "",
});
const fado = itinerary.days[0].blocks[1];

test("a change replaces the affected day and leaves the others alone", async () => {
  reply = { json: update([{ date: "2027-05-01", blocks: [block("Aquarium", { estCost: 25 }), fado] }]) };
  const { status, body } = await post(adaptTrip, { tripState, itinerary, trigger: "Rain on Saturday" });

  assert.equal(status, 200);
  assert.equal(body.needsClientDecision, false);
  const changed = applyUpdatedDays(itinerary, body.updatedDays);
  assert.deepEqual(changed.days[0].blocks.map((b) => b.activity), ["Aquarium", "Fado show"]);
  assert.equal(changed.days[1], itinerary.days[1]);
  assert.equal(itineraryCost(changed) - itineraryCost(itinerary), 5);
});

test("dropping something booked always asks first", async () => {
  reply = { json: update([{ date: "2027-05-01", blocks: [block("Aquarium")] }]) };
  const { body } = await post(adaptTrip, { tripState, itinerary, trigger: "Rain" });
  assert.equal(body.needsClientDecision, true);
});

test("a change to a day outside the plan, or without updated days, is rejected", async () => {
  reply = { json: update([{ date: "Saturday", blocks: [block("Aquarium")] }]) };
  assert.equal((await post(adaptTrip, { tripState, itinerary, trigger: "Rain" })).status, 502);
  reply = { json: update(undefined) };
  assert.equal((await post(adaptTrip, { tripState, itinerary, trigger: "Rain" })).status, 502);
});

test("each call has room for a long plan", async () => {
  reply = { json: itinerary };
  const { status, body } = await post(generateItinerary, { tripState });
  assert.equal(status, 200);
  assert.deepEqual(body.itinerary, itinerary);
  assert.equal(requests[0].max_tokens, 20_000);
});

test("a reply that was cut off gives a readable error", async () => {
  reply = { json: itinerary, stopReason: "max_tokens" };
  const { status, body } = await post(generateItinerary, { tripState });
  assert.equal(status, 500);
  assert.match(body.error, /too long/);
});

test("bad or oversized requests are refused before Claude is called", async () => {
  const withDates = (start, end) => ({ tripState: { ...tripState, dates: { start, end } } });
  const refused = [
    [generateItinerary, undefined],
    [generateItinerary, withDates("2027-05-01", "2027-05-22")],
    [generateItinerary, withDates("2027-05-02", "2027-05-01")],
    [generateItinerary, withDates("soon", "later")],
    [generateItinerary, { tripState: { ...tripState, mustDos: ["x".repeat(200_000)] } }],
    [adaptTrip, { tripState, itinerary }],
    [adaptTrip, { tripState, itinerary, trigger: "x".repeat(1_001) }],
    [adaptTrip, { tripState, trigger: "Rain" }],
  ];
  for (const [handler, body] of refused) {
    assert.equal((await post(handler, body)).status, 400);
  }
  assert.equal(requests.length, 0);

  reply = { json: itinerary };
  assert.equal((await post(generateItinerary, withDates("2027-05-01", "2027-05-21"))).status, 200);
});
