import nodemailer from 'nodemailer';
import { env } from './env.js';
import { logger } from './logger.js';

let transporter = null;

export function isMailConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export function getMailTransporter() {
  if (!isMailConfigured()) {
    return null;
  }

  if (!transporter) {
    const isGmail = env.SMTP_HOST.toLowerCase().includes('gmail.com');
    transporter = nodemailer.createTransport({
      ...(isGmail ? { service: 'gmail' } : {}),
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }

  return transporter;
}

export async function verifyMailConnection() {
  const client = getMailTransporter();
  if (!client) {
    logger.info('SMTP not configured; email delivery disabled');
    return false;
  }
  try {
    await client.verify();
    logger.info('SMTP server connection verified');
    return true;
  } catch (err) {
    logger.warn('SMTP verification failed', { error: err.message });
    return false;
  }
}
