const STORAGE_KEY = "trip-planner-state-v1";

const el = (id) => document.getElementById(id);
const statusEl = el("status");
const runBtn = el("run-btn");

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // localStorage unavailable (private window, etc) -- app still works for this session
  }
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function splitList(value) {
  return (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function callApi(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `${path} failed with ${res.status}`);
  }
  return data;
}

function renderItinerary(itinerary) {
  const view = el("itinerary-view");
  if (!itinerary || !itinerary.days) {
    view.innerHTML = "<p class=\"hint\">No itinerary yet.</p>";
    return;
  }
  view.innerHTML = itinerary.days
    .map(
      (day) => `
      <div class="day-block">
        <h3>${escapeHtml(day.date)}</h3>
        <table>
          <thead><tr><th>Time</th><th>Activity</th><th>Est. cost</th><th>Status</th></tr></thead>
          <tbody>
            ${day.blocks
              .map(
                (b) => `
              <tr>
                <td>${escapeHtml(b.time)}</td>
                <td>${escapeHtml(b.activity)}${b.notes ? `<br><span class="hint">${escapeHtml(b.notes)}</span>` : ""}</td>
                <td>${formatMoney(b.estCost)}</td>
                <td><span class="badge ${b.bookingStatus}">${escapeHtml(b.bookingStatus.replace("_", " "))}</span></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`
    )
    .join("");
}

function renderBudget(budget) {
  const view = el("budget-view");
  if (!budget) {
    view.innerHTML = "<p class=\"hint\">No budget yet.</p>";
    return;
  }
  view.innerHTML = `
    <table>
      <thead><tr><th>Category</th><th>Planned</th><th>Actual</th><th>Remaining</th></tr></thead>
      <tbody>
        ${budget.categories
          .map(
            (c) => `
          <tr>
            <td>${escapeHtml(c.name)}${c.notes ? `<br><span class="hint">${escapeHtml(c.notes)}</span>` : ""}</td>
            <td>${formatMoney(c.planned, budget.currency)}</td>
            <td>${formatMoney(c.actual, budget.currency)}</td>
            <td>${formatMoney(c.remaining, budget.currency)}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <p class="${budget.overBudget ? "overbudget" : ""}">
      Total: ${formatMoney(budget.totalPlanned, budget.currency)} / ${formatMoney(budget.totalCeiling, budget.currency)}
      ${budget.overBudget ? " -- OVER BUDGET" : ""}
    </p>
    ${
      budget.overBudget && budget.overageOptions?.length
        ? `<ul>${budget.overageOptions.map((o) => `<li>${escapeHtml(o)}</li>`).join("")}</ul>`
        : ""
    }
  `;
}

function renderFoodFun(foodFun) {
  const view = el("foodfun-view");
  if (!foodFun || !foodFun.recommendations) {
    view.innerHTML = "<p class=\"hint\">No recommendations yet.</p>";
    return;
  }
  view.innerHTML = foodFun.recommendations
    .map(
      (r) => `
      <div class="day-block">
        <h3>${escapeHtml(r.day)} -- ${escapeHtml(r.slot)}</h3>
        <div class="options-row">
          ${r.options
            .map(
              (o) => `
            <div class="option-card">
              <b>${escapeHtml(o.name)}</b>
              ${escapeHtml(o.type)} &middot; ${formatMoney(o.estCost)}<br>
              <span class="hint">${escapeHtml(o.tradeoff || "")}</span>
            </div>`
            )
            .join("")}
        </div>
      </div>`
    )
    .join("");
}

function renderDecisions(decisions) {
  const section = el("decisions");
  const list = el("decisions-list");
  if (!decisions || decisions.length === 0) {
    section.classList.add("hidden");
    return;
  }
  section.classList.remove("hidden");
  list.innerHTML = decisions
    .map(
      (d) => `<li><b>${escapeHtml(d.question)}</b><br>${escapeHtml(d.recommendation)}
        <br><span class="hint">Default if no reply by ${escapeHtml(d.deadline || "soon")}: ${escapeHtml(d.default)}</span></li>`
    )
    .join("");
}

function renderChangelog(changelog) {
  const list = el("changelog-list");
  if (!changelog || changelog.length === 0) {
    list.innerHTML = "<li class=\"hint\">No changes logged yet.</li>";
    return;
  }
  list.innerHTML = changelog
    .map((c) => `<li><b>${escapeHtml(c.what)}</b> -- <span class="hint">${escapeHtml(c.why)}</span></li>`)
    .join("");
}

function render(state) {
  if (!state) return;
  el("results").classList.remove("hidden");
  renderItinerary(state.itinerary);
  renderBudget(state.budget);
  renderFoodFun(state.foodFun);
  renderDecisions(state.decisionsNeeded);
  renderChangelog(state.changelog);
}

function formatMoney(amount, currency) {
  if (typeof amount !== "number") return "--";
  const c = currency || currentState?.budget?.currency || currentState?.tripState?.currency || "";
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${c}`.trim();
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

let currentState = loadState();
if (currentState) render(currentState);

el("intake-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);

  const tripState = {
    destination: form.get("destination"),
    dates: { start: form.get("startDate"), end: form.get("endDate") },
    partySize: Number(form.get("partySize")),
    budgetCeiling: Number(form.get("budgetCeiling")),
    currency: form.get("currency").toUpperCase(),
    mustDos: splitList(form.get("mustDos")),
    constraints: splitList(form.get("constraints")),
  };

  runBtn.disabled = true;
  setStatus("Planning itinerary, food & fun, and budget -- this takes a moment...");

  try {
    const result = await callApi("/api/orchestrateTrip", { tripState });
    currentState = result;
    saveState(currentState);
    render(currentState);
    setStatus("Plan ready. Review the decisions below, or describe a change any time.");
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    runBtn.disabled = false;
  }
});

el("adapt-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentState) return;
  const form = new FormData(e.target);
  const trigger = form.get("trigger");
  const adaptView = el("adapt-view");
  adaptView.innerHTML = "<p class=\"hint\">Checking impact...</p>";

  try {
    const update = await callApi("/api/adaptTrip", {
      tripState: currentState.tripState,
      itinerary: currentState.itinerary,
      trigger,
    });

    currentState.changelog = [{ what: update.changelogEntry, why: trigger }, ...(currentState.changelog || [])];
    saveState(currentState);
    renderChangelog(currentState.changelog);

    adaptView.innerHTML = `
      <p><b>${escapeHtml(update.changelogEntry)}</b></p>
      ${
        update.proposedChanges?.length
          ? `<ul>${update.proposedChanges.map((c) => `<li>${escapeHtml(c.day)}: ${escapeHtml(c.change)} -- <span class="hint">${escapeHtml(c.reason)}</span></li>`).join("")}</ul>`
          : ""
      }
      ${
        update.needsClientDecision
          ? `<p class="overbudget">Needs your call: ${escapeHtml(update.decisionPrompt || "")}</p>`
          : "<p class=\"hint\">Applied automatically -- reversible, see changelog.</p>"
      }
    `;
    e.target.reset();
  } catch (err) {
    adaptView.innerHTML = `<p class="status error">${escapeHtml(err.message)}</p>`;
  }
});
