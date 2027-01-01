# Evently Frontend — Event Ticketing System

A plain HTML, CSS and JavaScript frontend starter for the Event Ticketing System backend.

## Folder contents
- `index.html`: landing page
- `pages/`: login, registration, event details, attendee and organiser pages
- `css/`: shared, authentication, event and dashboard styles
- `js/`: API helper and page behaviour
- `assets/`: place your logo, images and icons here

## Run the frontend
1. Start your PostgreSQL-backed Express backend.
2. Open `js/config.js` and set `API_BASE_URL` to your backend address. The default is `http://localhost:5000`.
3. Open the `Frontend` folder in VS Code.
4. Use the VS Code Live Server extension and open `index.html`.

Do not open pages by double-clicking the HTML files if browser fetch requests are blocked by local file restrictions.

## Important: match your backend routes
This frontend uses example route paths:
- `POST /users/register`
- `POST /users/login`
- `GET /events/all`
- `GET /events/getone/:id`
- `POST /events/add`
- `PUT /events/update/:id`
- `POST /bookings/add`
- `GET /bookings/my-bookings`
- `GET /tickets/my-tickets`
- `POST /tickets/verify`

Your backend may use different route names or response shapes. Check your `Routes/` and `Controller/` files and update the URL strings in `js/` to match them. The frontend and backend must agree on request fields too (for example `event_id` versus `eventId`).

## Authentication
The starter stores the JWT and basic user information in `sessionStorage`. This keeps the login for the current browser tab session. For a production system, review your authentication and token storage approach, HTTPS, validation, rate limiting and server-side authorization.

## Payments
Payment initiation is intentionally only a starter placeholder. Your M-Pesa flow must be driven and confirmed by the backend callback/status endpoint. Never treat a browser response as proof that payment succeeded.

## Notes
This is a starter frontend scaffold, not a guarantee that every route will work unchanged with your backend. Test each page against your actual API and adjust endpoint names and payloads as necessary.
