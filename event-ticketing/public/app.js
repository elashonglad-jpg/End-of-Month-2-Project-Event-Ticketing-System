const form = document.querySelector("#search-form");

const events = document.querySelector("#events");
const message = document.querySelector("#message");

// Add text safely to an event card.
function addText(card, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  card.appendChild(element);
}

function showEvent(event) {
  const card = document.createElement("article");
  card.className = "card";
  addText(card, "h3", event.title);
  if (event.description) addText(card, "p", event.description);
  addText(card, "p", `Date: ${new Date(event.event_date).toLocaleString()}`);
  addText(card, "p", `Venue: ${event.venue}`);
  for (const type of event.ticket_types || []) {
    addText(card, "p", `${type.name}: KSh ${Number(type.price).toLocaleString()} · ${type.available} left`);
  }
  addText(card, "p", `Tickets left: ${event.tickets_left}`);
  events.appendChild(card);
}

async function loadEvents() {
  events.replaceChildren();
  message.textContent = "Loading events...";
  try {
    const filters = new URLSearchParams(new FormData(form));
    const response = await fetch(`/events?${filters}`);
    if (!response.ok) throw new Error("Could not load events");
    const data = await response.json();
    data.events.forEach(showEvent);
    message.textContent = data.events.length ? "" : "No upcoming events found.";
  } catch (error) {
    message.textContent = "Could not load events. Check that the server is running and the database tables are set up.";
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadEvents();
});
loadEvents();

form.addEventListener("reset", () => setTimeout(loadEvents, 0));
