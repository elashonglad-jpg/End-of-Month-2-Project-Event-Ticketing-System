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
    input.dataset.field = field; input.type = kind; input.value = value;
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
  const types = [];
  for (const row of byId("type-rows").children) {
    const name = row.querySelector('[data-field="name"]').value.trim();
    const price = row.querySelector('[data-field="price"]').value;
    const capacity = row.querySelector('[data-field="capacity"]').value;
    // Starter rows with no price or quantity are optional.
    if (price === "" && capacity === "") continue;
    if (!name || price === "" || capacity === "" || Number(price) < 0 || !Number.isInteger(Number(capacity)) || Number(capacity) < 1) {
      throw new Error("Each ticket type needs a name, price and positive quantity.");
    }
    types.push({ id: row.dataset.id ? Number(row.dataset.id) : undefined,
      name, price: Number(price), capacity: Number(capacity) });
  }
  if (!types.length) throw new Error("Enter a price and quantity for at least one ticket type.");
  return types;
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

// ---- M-Pesa payment panel ----
// selectedPaymentBooking is the booking whose "Payment details" button was clicked.
// sentPrompts remembers which bookings already had an STK push sent this session.
let selectedPaymentBooking = null;
const sentPrompts = new Set();

// Show the payment box with the booking amount and a phone number input.
function showPaymentSummary(booking) {
  selectedPaymentBooking = booking;
  byId("payment-summary").hidden = false;
  byId("payment-details").textContent = `${booking.title} · ${booking.quantity} ticket(s) · KSh ${booking.total_amount}`;
  const sent = sentPrompts.has(booking.id);
  byId("payment-status").textContent = sent ?
    "M-Pesa prompt sent. Approve it on your phone, then check the payment status." :
    "Enter your M-Pesa phone number to receive an STK push prompt.";
  byId("record-payment").disabled = sent;
  byId("record-payment").title = sent ? "M-Pesa prompt already sent for this booking." : "";
  byId("check-payment").hidden = !sent;
}
async function loadBookings() {
  const { bookings } = await api("/bookings/mine");
  const list = byId("bookings");
  list.replaceChildren();
  if (!bookings.length) item(list, "No bookings yet.");
  for (const booking of bookings) {
    const actions = booking.status === "pending" ? [
      ["Payment details", () => showPaymentSummary(booking)],
      ["Cancel booking", async () => {
        if (!confirm("Cancel this pending booking?")) return;
        await api(`/bookings/${booking.id}/cancel`, "PATCH");
        await loadBookings();
        await loadEvents();
        notice("Booking cancelled. Tickets are available again.");
      }]
    ] : booking.status === "cancelled" ? [
      ["Delete", async () => {
        if (!confirm("Delete this cancelled booking?")) return;
        await api(`/bookings/${booking.id}`, "DELETE");
        await loadBookings();
        notice("Cancelled booking deleted.");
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
  byId("close-payment").addEventListener("click", () => { byId("payment-summary").hidden = true; selectedPaymentBooking = null; });
  // "Send M-Pesa prompt": ask the backend to start an STK push to the entered phone.
  // Show errors inside this panel (not in the notice at the top of the page).
  byId("record-payment").addEventListener("click", async () => {
    if (!selectedPaymentBooking) return;
    const button = byId("record-payment");
    const status = byId("payment-status");
    const phone = byId("mpesa-phone").value.trim();
    if (!phone) { status.textContent = "Enter your M-Pesa phone number first."; return; }
    button.disabled = true;
    status.textContent = "Sending M-Pesa prompt...";
    try {
      const result = await api("/payments/start", "POST", { booking_id: selectedPaymentBooking.id, phone });
      sentPrompts.add(selectedPaymentBooking.id);
      status.textContent = result.message;
      button.title = "M-Pesa prompt already sent for this booking.";
      byId("check-payment").hidden = false;
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
  // "Check payment status": ask the backend if Safaricom's callback has confirmed payment.
  byId("check-payment").addEventListener("click", async () => {
    if (!selectedPaymentBooking) return;
    const status = byId("payment-status");
    status.textContent = "Checking payment status...";
    try {
      const { payment } = await api(`/payments/status/${selectedPaymentBooking.id}`);
      if (payment.status === "confirmed" || payment.booking_status === "paid") {
        sentPrompts.delete(selectedPaymentBooking.id);
        status.textContent = `Payment confirmed${payment.mpesa_receipt ? ` · Receipt ${payment.mpesa_receipt}` : ""}. Your tickets are ready.`;
        byId("check-payment").hidden = true;
        await loadBookings(); await loadEvents(); await loadTickets();
        notice("Payment confirmed. Tickets are available under My tickets.");
      } else {
        status.textContent = payment.status === "failed" ?
          `Payment failed${payment.result_desc ? `: ${payment.result_desc}` : ""}. You can try again.` :
          "Payment is still pending. Approve the prompt on your phone and check again.";
      }
    } catch (error) {
      status.textContent = error.message;
    }
  });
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
  byId("event-form").addEventListener("invalid", () => {
    byId("event-status").textContent = "Please complete the highlighted fields.";
  }, true);
  byId("event-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = byId("event-status");
    const isEditing = Boolean(editingId);
    status.textContent = "Saving event...";
    try {
      const data = { title: byId("title").value, description: byId("description").value,
        event_date: byId("event-date").value, venue: byId("venue").value,
        ticket_types: readTypeRows() };
      if (isEditing) await api(`/events/${editingId}`, "PUT", data);
      else await api("/events", "POST", data);
      resetEventForm();
      status.textContent = isEditing ? "Event updated successfully." : "Event created successfully.";
      run(loadEvents);
    } catch (error) {
      status.textContent = error.message || "Could not save the event.";
    }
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
