import nodemailer from "nodemailer";

let transport;

export function emailIsConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendTicketEmail(job) {
  if (!emailIsConfigured()) throw new Error("Email settings are missing.");
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: job.recipient,
    subject: job.subject,
    text: job.message
  });
}
