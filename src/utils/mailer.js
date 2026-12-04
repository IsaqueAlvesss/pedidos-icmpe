// Envio de e-mail opcional. Só funciona se SMTP_HOST estiver no .env;
// sem configuração, as funções apenas retornam false (o sistema segue normal).
const nodemailer = require('nodemailer');

let transporter = null;
function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  return transporter;
}

const appUrl = () => String(process.env.APP_URL || '').replace(/\/$/, '');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function layout(title, bodyHtml, button) {
  return `<!doctype html><html><body style="margin:0;background:#F3F5F9;font-family:Arial,sans-serif;color:#2A3350">
  <div style="max-width:560px;margin:0 auto;padding:24px 16px">
    <div style="background:#2147C6;color:#fff;border-radius:16px 16px 0 0;padding:20px 24px">
      <div style="font-size:12px;opacity:.85">Triagem de Sonorização · ICM Pernambuco</div>
      <div style="font-size:20px;font-weight:bold;margin-top:6px">${esc(title)}</div>
    </div>
    <div style="background:#fff;border-radius:0 0 16px 16px;padding:22px 24px;font-size:15px;line-height:1.6">
      ${bodyHtml}
      ${button ? `<p style="margin:22px 0 4px"><a href="${esc(button.href)}" style="background:#2147C6;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px;display:inline-block">${esc(button.label)}</a></p>` : ''}
    </div>
  </div></body></html>`;
}

async function send({ to, subject, text, html }) {
  const t = getTransporter();
  if (!t || !to) return false;
  try {
    await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text, html });
    return true;
  } catch (err) {
    console.error('Falha ao enviar e-mail:', err.message);
    return false;
  }
}

// E-mails da equipe: TEAM_NOTIFY_EMAILS no .env, separados por vírgula.
function teamEmails() {
  return String(process.env.TEAM_NOTIFY_EMAILS || '').split(',').map((x) => x.trim()).filter(Boolean);
}

async function notifyTeamNewRequest({ id, publicCode, churchName, city, severity, description }) {
  if (!getTransporter()) return false;
  const to = teamEmails();
  if (!to.length) return false;
  const link = `${appUrl()}/admin/requests/${id}`;
  const subject = `Novo pedido ${publicCode} · ${churchName}${severity === 'Critica' || severity === 'Alta' ? ' · gravidade ' + severity.toLowerCase() : ''}`;
  const text = `Chegou um novo pedido de sonorização.\n\nIgreja: ${churchName}\nCidade: ${city}\nGravidade: ${severity || '-'}\n\n${description || ''}\n\nAvaliar: ${link}`;
  const html = layout('Novo pedido para avaliar',
    `<p><b>${esc(churchName)}</b> · ${esc(city)}<br>OS ${esc(publicCode)} · Gravidade: ${esc(severity || '-')}</p>
     <p style="background:#F3F5F9;border-left:4px solid #E09A12;padding:12px 14px;border-radius:0 8px 8px 0;white-space:pre-line">${esc(description || '')}</p>`,
    { href: link, label: 'Avaliar o pedido' });
  return send({ to: to.join(','), subject, text, html });
}

module.exports = { notifyTeamNewRequest, isMailConfigured: () => Boolean(getTransporter()) };
