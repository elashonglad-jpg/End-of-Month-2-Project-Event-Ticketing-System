import pool from "../Db/database.js";
import { preparePendingTicketDeliveries } from "../services/ticketDeliveryServices.js";
import { emailIsConfigured, sendTicketEmail } from "../services/emailServices.js";

async function sendNextEmail() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT * FROM ticket_email_jobs WHERE sent_at IS NULL AND next_attempt_at <= NOW()
       ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`
    );
    const job = result.rows[0];
    if (!job) { await client.query("COMMIT"); return false; }
    try {
      await sendTicketEmail(job);
      await client.query("UPDATE ticket_email_jobs SET sent_at=NOW(), attempts=attempts+1, last_error=NULL WHERE id=$1", [job.id]);
    } catch (error) {
      await client.query(
        `UPDATE ticket_email_jobs SET attempts=attempts+1, last_error=$2,
         next_attempt_at=NOW() + INTERVAL '5 minutes' WHERE id=$1`, [job.id, error.message.slice(0, 500)]
      );
      console.error("Ticket email could not be sent. It will be retried.");
    }
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

async function run() {
  if (!emailIsConfigured()) {
    console.error("Add SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM to the project .env first.");
    await pool.end();
    process.exitCode = 1;
    return;
  }
  console.log("Ticket delivery worker is running. Press Ctrl+C to stop.");
  while (true) {
    try {
      await preparePendingTicketDeliveries();
      while (await sendNextEmail()) { /* Send each ready email. */ }
    } catch (error) { console.error("Ticket delivery:", error.message); }
    await new Promise((resolve) => setTimeout(resolve, 15000));
  }
}
run();
