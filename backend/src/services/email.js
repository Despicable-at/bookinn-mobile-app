const { env } = require('../config/env');

const purposeText = {
  verify_email: 'verify your BookInn email address',
  password_reset: 'reset your BookInn password',
  change_password: 'confirm your password change',
  host_activation: 'activate your approved BookInn host account',
};

async function sendCodeEmail(email, code, purpose) {
  const action = purposeText[purpose] || 'secure your BookInn account';
  if (env.emailMode === 'console') {
    if (env.nodeEnv === 'production') throw new Error('Console email delivery is development-only. Configure an approved email delivery mode before production.');
    console.info(`[DEV EMAIL CODE] ${email} · ${action}: ${code}`);
    return { delivered: false, developmentCode: code };
  }
  if (env.emailMode !== 'brevo' || !env.brevoApiKey || !env.emailFromAddress) {
    throw new Error('Email delivery is not configured. Use EMAIL_MODE=console only for development or configure a supported sender.');
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'api-key': env.brevoApiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: env.emailFromName, email: env.emailFromAddress },
      to: [{ email }],
      subject: 'Your BookInn verification code',
      textContent: `Your code to ${action} is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      htmlContent: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1d2b24"><h2 style="color:#33c984">BookInn</h2><p>Use this code to ${action}:</p><div style="font-size:30px;font-weight:700;letter-spacing:8px;padding:18px;background:#f2fbf6;border-radius:12px;text-align:center">${code}</div><p>This code expires in 10 minutes. Never share it with anyone.</p></div>`,
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Brevo email delivery failed (${response.status}): ${body.slice(0, 300)}`);
  }
  return { delivered: true };
}

module.exports = { sendCodeEmail };
