const token = sessionStorage.getItem("ticketingToken");
const user = JSON.parse(sessionStorage.getItem("ticketingUser") || "null");
const byId = (id) => document.getElementById(id);
let myEvents = [];
let allEvents = [];
let editingId = null;

function notice(text) { byId("notice").textContent = text; }

async function api(url, method = "GET", body) {
  const headers = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function item(container, text, actions = []) {
  const row = document.createElement("div");
  row.className = "dashboard-item";
  const label = document.createElement("span");
  label.textContent = text;
  row.appendChild(label);
  for (const [name, action] of actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => run(action));
    row.appendChild(button);
  }
  container.appendChild(row);
}

async function run(action) {
  try { notice(""); await action(); }
  catch (error) { notice(error.message); }
}

function fillSelect(select, events) {
  select.replaceChildren();
  for (const event of events) {
    const option = document.createElement("option");
    option.value = event.id;
    option.textContent = event.title;
    select.appendChild(option);
  }
}

function fillBookingTypes() {
  const select = byId("booking-type");
  const event = allEvents.find((entry) => String(entry.id) === byId("booking-event").value);
  select.replaceChildren();
  for (const type of event?.ticket_types || []) {
    const option = document.createElement("option");
    option.value = type.id;
    option.textContent = `${type.name} · KSh ${type.price} · ${type.available} left`;
    option.disabled = Number(type.available) < 1;
    select.appendChild(option);
  }
}

function addTypeRow(type = {}) {
  const row = document.createElement("div");
  row.className = "type-row";
  if (type.id) row.dataset.id = type.id;
  for (const [field, label, value, kind] of [
    ["name", "Type name", type.name || "", "text"],
    ["price", "Price (KSh)", type.price ?? "", "number"],
    ["capacity", "Quantity available", type.capacity ?? "", "number"]
  ]) {
    const caption = document.createElement("label");
    caption.textContent = label;
    const input = document.createElement("input");
    input.dataset.field = field; input.type = kind; input.value = value; input.required = true;
    if (field === "price") { input.min = "0"; input.step = "0.01"; }
    if (field === "capacity") { input.min = "1"; input.step = "1"; }
    caption.appendChild(input); row.appendChild(caption);
  }
  const remove = document.createElement("button");
  remove.type = "button"; remove.textContent = "Remove type";
  remove.addEventListener("click", () => {
    if (byId("type-rows").children.length > 1) row.remove();
  });
  row.appendChild(remove); byId("type-rows").appendChild(row);
}

function renderTypeRows(types = ["Regular", "VIP", "VVIP", "Early Bird", "Student", "Group"].map((name) => ({ name }))) {
  byId("type-rows").replaceChildren();
  types.forEach(addTypeRow);
}

function readTypeRows() {
  return [...byId("type-rows").children].map((row) => ({
    id: row.dataset.id ? Number(row.dataset.id) : undefined,
    name: row.querySelector('[data-field="name"]').value,
    price: Number(row.querySelector('[data-field="price"]').value),
    capacity: Number(row.querySelector('[data-field="capacity"]').value)
  }));
}
async function loadEvents() {
  const { events } = await api("/events");
  allEvents = events;
  fillSelect(byId("booking-event"), events);
  fillBookingTypes();
  myEvents = events.filter((event) => String(event.organiser_id) === String(user.id));
  fillSelect(byId("report-event"), myEvents);
  byId("my-events").replaceChildren();
  for (const event of myEvents) {
    item(byId("my-events"), event.title, [
      ["Edit", () => editEvent(event)],
      ["Delete", async () => {
        if (!confirm(`Delete ${event.title}?`)) return;
        await api(`/events/${event.id}`, "DELETE");
        await loadEvents();
        notice("Event deleted.");
      }]
    ]);
  }
}

async function loadBookings() {
  const { bookings } = await api("/bookings/mine");
  const list = byId("bookings");
  list.replaceChildren();
  if (!bookings.length) item(list, "No bookings yet.");
  for (const booking of bookings) {
    const actions = booking.status === "pending" ? [
      ["Start payment", async () => {
        const result = await api("/payments/start", "POST", { booking_id: booking.id });
        notice(result.message);
      }],
      ["Cancel booking", async () => {
        if (!confirm("Cancel this pending booking?")) return;
        await api(`/bookings/${booking.id}/cancel`, "PATCH");
        await loadBookings();
        await loadEvents();
        notice("Booking cancelled. Tickets are available again.");
      }]
    ] : [];
    item(list, `${booking.title} · ${booking.quantity} ticket(s) · ${booking.status} · KSh ${booking.total_amount}`, actions);
  }
}

async function loadTickets() {
  const { tickets } = await api("/tickets/mine");
  const list = byId("my-tickets");
  list.replaceChildren();
  if (!tickets.length) item(list, "No confirmed tickets yet.");
  for (const ticket of tickets) item(list, `${ticket.title} · ${ticket.ticket_code} · ${ticket.checked_in_at ? "Used" : "Available"}`);
}

function editEvent(event) {
  editingId = event.id;
  byId("title").value = event.title;
  byId("description").value = event.description || "";
  const date = new Date(event.event_date);
  byId("event-date").value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  byId("venue").value = event.venue;
  renderTypeRows(event.ticket_types);
  byId("save-event").textContent = "Save changes";
  byId("cancel-edit").hidden = false;
}

function resetEventForm() {
  editingId = null;
  byId("event-form").reset();
  renderTypeRows();
  byId("save-event").textContent = "Create event";
  byId("cancel-edit").hidden = true;
}

function formAction(id, action) {
  byId(id).addEventListener("submit", (event) => { event.preventDefault(); run(action); });
}

if (!token || !user) {
  byId("login-prompt").hidden = false;
} else {
  byId("dashboard").hidden = false;
  byId("welcome").textContent = `Welcome, ${user.fullname} (${user.role}).`;
  document.querySelectorAll(".organiser-only").forEach((button) => { button.hidden = user.role !== "organiser"; });
  document.querySelectorAll("[data-section]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll(".panel").forEach((panel) => { panel.hidden = panel.id !== button.dataset.section; });
    if (button.dataset.section === "tickets-panel") run(loadTickets);
  }));
  byId("logout").addEventListener("click", () => { sessionStorage.removeItem("ticketingToken"); sessionStorage.removeItem("ticketingUser"); location.href = "/"; });
  byId("cancel-edit").addEventListener("click", resetEventForm);
  byId("add-type").addEventListener("click", () => {
    if (byId("type-rows").children.length >= 6) return notice("You can add up to six ticket types.");
    addTypeRow();
  });
  byId("booking-event").addEventListener("change", fillBookingTypes);
  renderTypeRows();
  formAction("booking-form", async () => {
    await api("/bookings", "POST", {
      event_id: Number(byId("booking-event").value),
      ticket_type_id: Number(byId("booking-type").value),
      quantity: Number(byId("quantity").value)
    });
    await loadBookings(); await loadEvents(); notice("Booking created. Start payment from My bookings.");
  });
  formAction("event-form", async () => {
    const data = { title: byId("title").value, description: byId("description").value,
      event_date: byId("event-date").value, venue: byId("venue").value,
      ticket_types: readTypeRows() };
    if (editingId) await api(`/events/${editingId}`, "PUT", data);
    else await api("/events", "POST", data);
    resetEventForm(); await loadEvents(); notice("Event saved.");
  });
  formAction("checkin-form", async () => {
    await api("/tickets/check-in", "POST", { ticket_code: byId("ticket-code").value });
    byId("checkin-form").reset(); notice("Ticket checked in.");
  });
  formAction("report-form", async () => {
    const { stats } = await api(`/dashboard/${byId("report-event").value}`);
    const report = byId("report"); report.replaceChildren();
    item(report, `${stats.title} · Sold ${stats.tickets_sold} · Remaining ${stats.tickets_remaining} · Revenue KSh ${stats.revenue} · Check-ins ${stats.check_ins}`);
  });
  run(async () => { await loadEvents(); await loadBookings(); });
}
