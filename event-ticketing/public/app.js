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
// Public listings are maintained separately from bookable demo events.
let catalogue = [];

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatListingDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-KE", {
    day: "numeric", month: "short", year: "numeric"
  });
}

function showCatalogue() {
  const container = document.querySelector("#catalogue");
  const status = document.querySelector("#catalogue-message");
  const filters = new FormData(form);
  const name = String(filters.get("search") || "").trim().toLowerCase();
  const venue = String(filters.get("venue") || "").trim().toLowerCase();
  const date = String(filters.get("date") || "");
  const today = localDateString(new Date());
  const matches = catalogue.filter((event) => event.end_date >= today &&
    event.title.toLowerCase().includes(name) && event.venue.toLowerCase().includes(venue) &&
    (!date || (event.start_date <= date && event.end_date >= date)));
  container.replaceChildren();
  status.textContent = matches.length ? "" : "No matching public listings.";
  for (const event of matches) {
    const card = document.createElement("article");
    card.className = "card";
    if (event.image) {
      const image = document.createElement("img");
      image.className = "listing-image";
      image.src = event.image;
      image.alt = "";
      image.loading = "lazy";
      card.appendChild(image);
    }
    addText(card, "h3", event.title);
    const dates = event.start_date === event.end_date ? formatListingDate(event.start_date) :
      `${formatListingDate(event.start_date)} – ${formatListingDate(event.end_date)}`;
    addText(card, "p", `Date: ${dates}`);
    addText(card, "p", `Venue: ${event.venue}`);
    addText(card, "p", event.category);
    const link = document.createElement("a");
    link.href = event.source_url;
    link.textContent = "Official event details";
    card.appendChild(link);
    container.appendChild(card);
  }
}

async function loadCatalogue() {
  try {
    const response = await fetch("/kenya-events.json");
    if (!response.ok) throw new Error("Could not load listings");
    catalogue = await response.json();
    showCatalogue();
  } catch {
    document.querySelector("#catalogue-message").textContent = "Public listings could not be loaded.";
  }
}

form.addEventListener("submit", showCatalogue);
form.addEventListener("reset", () => setTimeout(showCatalogue, 0));
loadCatalogue();
