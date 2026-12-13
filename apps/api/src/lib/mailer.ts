import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export const mailEnabled = () => transporter !== null;

/** Sends an email if SMTP is configured. Never throws: email is best-effort. */
export async function sendMail(to: string, subject: string, text: string) {
  if (!transporter) return false;
  try {
    await transporter.sendMail({ from: env.MAIL_FROM, to, subject, text });
    return true;
  } catch (err) {
    logger.warn({ err, to, subject }, 'email failed');
    return false;
  }
}
