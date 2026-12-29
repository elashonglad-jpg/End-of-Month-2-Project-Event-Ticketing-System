# M-Pesa (Daraja) setup for beginners

You do **not** need to have been taught this — here is every step from zero.
We use **sandbox** (test mode), so **no real money moves**.

## First: what is `.env`?

`.env` is a private text file in the main project folder:

```
C:\Users\maina\OneDrive\Desktop\endmonthproject\.env
```

It already exists and holds your database and JWT settings. The server reads it when it starts (look at `Db/database.js` and `index.js`). It is listed in `.gitignore`, so it is never uploaded to GitHub — that is where secrets belong.

To edit it: right-click `.env` → **Open with → Notepad** (or VS Code), add lines at the bottom, save, then restart the server.

Rules when writing lines in `.env`:
- One setting per line, like `KEY=value`.
- **No quotes** around the value, and **no spaces** around `=`.
- Do not share your Consumer Secret with anyone.

---

## Step 1: Get your Daraja app keys (free)

1. Open **https://developer.safaricom.co.ke/** in your browser.
2. Click **Register / Sign Up**, use your email, verify it, then log in.
3. Click **My Apps** → **Create a New App** (or "Add App").
4. Name it anything, e.g. `Event Ticketing`.
5. When asked for products, choose **M-Pesa Express Sandbox** (also called *Lipa na M-Pesa Sandbox*).
6. Save/Create the app. You will now see two values:
   - **Consumer Key**
   - **Consumer Secret**

Copy both somewhere safe. These two are **unique to you**.

## Step 2: Use the shared sandbox test values

Safaricom gives everyone the same test shortcode and passkey for sandbox:

- Shortcode: `174379`
- Passkey: `bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919`
- Sandbox test phone: `0708374149` (also written as `254708374149`)

You can also find these on the Daraja portal under **Documentation → M-Pesa Express → Test Credentials** or in the API Simulator.

## Step 3: Get a public HTTPS callback URL (for the reply)

Safaricom has to send the payment result back to your computer. It **cannot reach `localhost`**, so we use a free tunnel called **ngrok** to give your localhost a temporary public `https://` address.

1. Go to **https://dashboard.ngrok.com/** and create a free account.
2. On the setup page, copy your **authtoken** (it looks like a long random string).
3. Open a terminal (PowerShell) and run:

   ```powershell
   ngrok config add-authtoken PASTE_YOUR_AUTHTOKEN_HERE
   ngrok http 3001
   ```

   If `ngrok` is not recognised, download it first from https://ngrok.com/download, unzip it, and put `ngrok.exe` in a folder added to your PATH (or run it from that folder).

4. ngrok prints a **Forwarding** line like:

   ```
   Forwarding   https://abcd-1234-5678.ngrok-free.app -> http://localhost:3001
   ```

5. Copy that `https://` URL and add `/payments/mpesa-callback` to the end:

   ```
   https://abcd-1234-5678.ngrok-free.app/payments/mpesa-callback
   ```

Keep the ngrok terminal **open** while you test. On the free plan the URL changes every time you restart ngrok, so you must update `.env` and restart the server each time.

---

## Step 4: Add the lines to your `.env`

Open `C:\Users\maina\OneDrive\Desktop\endmonthproject\.env` and add these at the bottom (replace the two placeholders with your own Consumer Key and Secret):

```env
MPESA_ENV=sandbox
MPESA_CONSUMER_KEY=YOUR_CONSUMER_KEY_FROM_DARAJA
MPESA_CONSUMER_SECRET=YOUR_CONSUMER_SECRET_FROM_DARAJA
MPESA_SHORTCODE=174379
MPESA_PASSKEY=bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919
MPESA_CALLBACK_URL=https://YOUR_NGROK_URL/payments/mpesa-callback
```

Save the file. There is a matching template in the project root called `.env.example` if you want to compare.

## Step 5: Restart the server and try it

1. In the terminal running `npm start`, press **Ctrl + C**, then run `npm start` again.
2. Open **http://localhost:3001/dashboard.html** and log in.
3. Under **My bookings**, click **Payment details**.
4. Enter `0708374149` (sandbox test number) and click **Send M-Pesa prompt**.
5. The prompt should appear on the test handset / Daraja simulator. Approve it, then click **Check payment status**. Once confirmed, your ticket code appears under **My tickets**.

---

## How to figure this out from the project yourself

- **`.env.example`** (project root) — lists every setting the app expects.
- **`event-ticketing/README.md`** — the "M-Pesa in plain English" and "If it does not work" sections.
- **`event-ticketing/services/paymentServices.js`** — the function `mpesaIsConfigured()` shows the exact 5 keys the code checks before it will send a prompt.
- **`event-ticketing/Controller/paymentController.js`** — the error messages tell you what is wrong (for example `M-Pesa settings are not configured in .env.`).
- **`npm test`** — verifies the payment code works without needing Daraja keys.

## Common problems

| What you see | What to check |
| --- | --- |
| `M-Pesa settings are not configured in .env.` | One of the 5 `MPESA_*` lines is missing, blank, or has a typo/space |
| `Could not send M-Pesa prompt` (502) | Wrong Consumer Key/Secret, or the app does not have the M-Pesa Express Sandbox product attached |
| No prompt on the phone | Use the registered sandbox test number `0708374149`; check your phone has signal |
| Payment succeeds on phone but booking stays `pending` | ngrok is closed or `MPESA_CALLBACK_URL` is wrong; check the terminal for callback messages |
