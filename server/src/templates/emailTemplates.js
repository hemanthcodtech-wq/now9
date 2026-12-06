export function wrapEmailLayout({ title, bodyHtml }) {
  return `
    <!doctype html>
    <html>
      <body style="margin:0;padding:0;background:#070709;font-family:Inter,Arial,sans-serif;color:#f3f4f6;">
        <div style="max-width:560px;margin:24px auto;background:#111217;border:1px solid #2b2b38;border-radius:16px;overflow:hidden;">
          <div style="background:linear-gradient(90deg,#f5c754,#c58319);padding:18px 24px;color:#000;">
            <strong style="font-size:18px;letter-spacing:0.5px;">NOW 9 • Your Vote, Your Voice</strong>
          </div>
          <div style="padding:24px;">
            <h2 style="margin:0 0 12px;font-size:18px;color:#fde047;">${title}</h2>
            <div style="font-size:14px;line-height:1.6;color:#d1d5db;">${bodyHtml}</div>
          </div>
          <div style="padding:14px 24px;border-top:1px solid #22232c;font-size:11px;color:#9ca3af;">
            NOW 9 Public Opinion &amp; Survey Platform • Hyderabad, India
          </div>
        </div>
      </body>
    </html>
  `;
}

export function buildVerificationEmail({ fullName, verifyUrl }) {
  return {
    subject: 'Verify your NOW 9 email address',
    html: wrapEmailLayout({
      title: 'Confirm your email address',
      bodyHtml: `
        <p>Hello ${fullName || 'Citizen'},</p>
        <p>Welcome to NOW 9. Please verify your email address by clicking the link below:</p>
        <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 18px;background:#f5c754;color:#000;font-weight:700;text-decoration:none;border-radius:8px;">Verify Email</a></p>
        <p>This link expires in 24 hours. If you did not create an account, you can ignore this email.</p>
      `
    })
  };
}

export function buildPasswordResetEmail({ fullName, resetUrl }) {
  return {
    subject: 'Reset your NOW 9 password',
    html: wrapEmailLayout({
      title: 'Password Reset Request',
      bodyHtml: `
        <p>Hello ${fullName || 'Citizen'},</p>
        <p>We received a request to reset your password. Click below to choose a new password:</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#f5c754;color:#000;font-weight:700;text-decoration:none;border-radius:8px;">Reset Password</a></p>
        <p>This link expires in 1 hour. If you did not request a reset, your account remains secure.</p>
      `
    })
  };
}
