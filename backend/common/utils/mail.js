const nodemailer = require('nodemailer');

function mailConfig(settings) {
  const host = settings?.smtpHost || process.env.SMTP_HOST;
  const user = settings?.smtpUser || process.env.SMTP_EMAIL;
  const pass = settings?.smtpPass || process.env.SMTP_PASSWORD;
  if (!host || !user || !pass) return null;
  const port = Number(settings?.smtpHost ? settings.smtpPort : process.env.SMTP_PORT) || 587;
  return { host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10000, socketTimeout: 15000 };
}

const sendEmail = async (options, config) => {
  const transporter = nodemailer.createTransport(config);

  const message = {
    from: { name: process.env.FROM_NAME || 'VidyAstra', address: process.env.FROM_EMAIL || config.auth.user },
    to: options.email,
    subject: options.subject,
    text: options.message
  };

  await transporter.sendMail(message);
};

module.exports = { mailConfig, sendEmail };
