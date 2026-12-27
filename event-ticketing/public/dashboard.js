const token = sessionStorage.getItem("ticketingToken");
const user = JSON.parse(sessionStorage.getItem("ticketingUser") || "null");
const byId = (id) => document.getElementById(id);
let myEvents = [];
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

async function loadEvents() {
  const { events } = await api("/events");
  fillSelect(byId("booking-event"), events);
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
    const actions = booking.status === "pending" ? [["Start payment", async () => {
      const result = await api("/payments/start", "POST", { booking_id: booking.id });
      notice(result.message);
    }]] : [];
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
  byId("price").value = event.ticket_price;
  byId("capacity").value = event.capacity;
  byId("save-event").textContent = "Save changes";
  byId("cancel-edit").hidden = false;
}

function resetEventForm() {
  editingId = null;
  byId("event-form").reset();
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
  formAction("booking-form", async () => {
    await api("/bookings", "POST", { event_id: Number(byId("booking-event").value), quantity: Number(byId("quantity").value) });
    await loadBookings(); await loadEvents(); notice("Booking created. Start payment from My bookings.");
  });
  formAction("event-form", async () => {
    const data = { title: byId("title").value, description: byId("description").value,
      event_date: byId("event-date").value, venue: byId("venue").value,
      ticket_price: Number(byId("price").value), capacity: Number(byId("capacity").value) };
    if (editingId) {
      // The update service uses these field names.
      await api(`/events/${editingId}`, "PUT", { title: data.title, description: data.description, eventDate: data.event_date, venue: data.venue, price: data.ticket_price, capacity: data.capacity });
    } else await api("/events", "POST", data);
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
