import { env } from '../config/env.js';
import { getMailTransporter } from '../config/mail.js';
import { logger } from '../config/logger.js';

export async function sendEmail({ to, subject, html, text = '' }) {
  const transporter = getMailTransporter();
  if (!transporter) {
    logger.info('Email skipped (SMTP not configured)', { to, subject });
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  try {
    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject,
      text: text || subject,
      html
    });
    logger.info('Email sent successfully', { to, subject, messageId: info.messageId });
    return { delivered: true, messageId: info.messageId };
  } catch (err) {
    logger.error('Email delivery failed', { to, subject, error: err.message });
    return { delivered: false, error: err.message };
  }
}
