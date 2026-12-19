import nodemailer from 'nodemailer';
import { config } from '../config.js';

export interface ReminderEmail {
  to: string;
  subject: string;
  text: string;
}

export async function sendReminderEmail(message: ReminderEmail) {
  const { host, port, from } = config.smtp;
  if (!host) return 'not_sent';
  try {
    const transport = nodemailer.createTransport({ host, port, secure: port === 465 });
    await transport.sendMail({ from, ...message });
    return 'sent';
  } catch {
    // SMTP errors can contain recipient and message data.
    return 'failed';
  }
}
