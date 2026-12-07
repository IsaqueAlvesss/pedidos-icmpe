// Relatório de prioridades (planejamento de atendimento por semestre).
// Mesma identidade do comprovante: azul #2147C6, âmbar #E09A12, logo oficial da ICM.
const fs = require('fs');
const path = require('path');
const { statusLabel } = require('./status');
const { PRIORITY_SCOPES } = require('./planning');

const C = {
  brand: '#2147C6', brand50: '#EEF2FE', amber: '#E09A12', amber50: '#FDF4E3',
  ink: '#0E1630', text: '#2A3350', muted: '#667090', line: '#E4E8F1', bg: '#F3F5F9',
  red: '#C2333F', red50: '#FCEBEC', teal: '#0E8A7E', teal50: '#E5F5F3', gray: '#8A93AB'
};
const LOGO = path.join(__dirname, '..', 'public', 'images', 'logo-icm-oficial.png');
const SEVERITY = { Critica: 'Gravidade crítica', Alta: 'Gravidade alta', Media: 'Gravidade média', Baixa: 'Gravidade baixa' };

function groupTone(title) {
  if (/^Urg/i.test(title)) return { color: C.red, soft: C.red50 };
  if (/^1º/.test(title)) return { color: C.brand, soft: C.brand50 };
  if (/^2º/.test(title)) return { color: C.teal, soft: C.teal50 };
  return { color: C.gray, soft: C.bg };
}

function drawPrioritiesPdf(doc, { year, scope, rows, groups, issuedAt = new Date() }) {
  const M = 42;
  const W = doc.page.width - M * 2;
  const bottom = doc.page.height - 56;
  const date = issuedAt.toLocaleString('pt-BR', { timeZone: 'America/Recife', dateStyle: 'short', timeStyle: 'short' });
  const scopeLabel = PRIORITY_SCOPES[scope];
  const hasLogo = fs.existsSync(LOGO);

  // ---------- Cabeçalhos ----------
  const fullHeader = () => {
    let y = 36;
    if (hasLogo) doc.image(LOGO, M, y, { height: 30 });
    doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted)
      .text('PLANEJAMENTO DE ATENDIMENTO', M, y + 1, { width: W, align: 'right', characterSpacing: 1 });
    doc.font('Helvetica').fontSize(9).fillColor(C.text)
      .text('Triagem de Sonorização · Pernambuco', M, y + 14, { width: W, align: 'right' });
    y += 46;
    doc.rect(M, y, W, 3).fill(C.brand);
    doc.rect(M + W * 0.62, y, W * 0.1, 3).fill(C.amber);
    y += 22;
    doc.font('Helvetica-Bold').fontSize(24).fillColor(C.ink).text('Prioridades de Sonorização', M, y);
    y += 32;
    doc.font('Helvetica').fontSize(10.5).fillColor(C.text).text(`Atendimento de ${year}  ·  ${scopeLabel}`, M, y);
    doc.y = y + 26;
  };
  const shortHeader = () => {
    const y = 30;
    if (hasLogo) doc.image(LOGO, M, y, { height: 20 });
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.ink)
      .text(`Prioridades de Sonorização · ${year} · ${scopeLabel}`, M, y + 5, { width: W, align: 'right' });
    doc.moveTo(M, y + 30).lineTo(M + W, y + 30).lineWidth(0.6).strokeColor(C.line).stroke();
    doc.y = y + 46;
  };

  // ---------- Paginação (com barra lateral do cartão que continua) ----------
  let card = null; // { top, color }
  let section = null; // { title, tone }
  const closeCardSegment = () => {
    if (card) doc.rect(M, card.top, 3, Math.max(doc.y - card.top - 4, 6)).fill(card.color);
  };
  const newPage = () => {
    closeCardSegment();
    doc.addPage();
    shortHeader();
    if (section) {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(section.tone.color)
        .text(section.title.toUpperCase() + '  ·  CONTINUAÇÃO', M, doc.y, { characterSpacing: 0.8 });
      doc.y += 16;
    }
    if (card) card.top = doc.y;
  };
  const ensure = (h) => { if (doc.y + h > bottom) newPage(); };

  // Texto quebrado linha a linha: notas longas seguem na próxima página sem corte.
  const lines = (text, { x = M, w = W, font = 'Helvetica', size = 9.5, color = C.text, gap = 3.6 } = {}) => {
    doc.font(font).fontSize(size);
    for (const source of String(text || '').replace(/\r/g, '').split('\n')) {
      const words = source.split(/\s+/).filter(Boolean);
      const out = []; let line = '';
      for (const word of words) {
        let part = '';
        for (const ch of word) {
          if (doc.widthOfString(part + ch) > w) { if (line) { out.push(line); line = ''; } out.push(part); part = ''; }
          part += ch;
        }
        const cand = line ? line + ' ' + part : part;
        if (doc.widthOfString(cand) > w) { out.push(line); line = part; } else line = cand;
      }
      if (line || !words.length) out.push(line);
      for (const value of out) {
        ensure(size + gap + 2);
        const y = doc.y;
        doc.font(font).fontSize(size).fillColor(color).text(value, x, y, { lineBreak: false });
        doc.y = y + size + gap;
      }
    }
  };

  const chip = (label, x, y, tone) => {
    doc.font('Helvetica-Bold').fontSize(7.5);
    const w = doc.widthOfString(label) + 14;
    doc.roundedRect(x, y, w, 15, 7.5).fill(tone.soft);
    doc.fillColor(tone.color).text(label, x + 7, y + 4, { lineBreak: false });
    return w;
  };

  // ---------- Página 1 ----------
  fullHeader();

  const undefinedCount = rows.filter(r => !r.urgent_at && (!r.planning_year || !r.planning_semester)).length;
  const stats = [
    [rows.length, 'Pedidos aprovados', C.ink],
    [new Set(rows.map(r => r.church_code || r.church_name)).size, 'Igrejas', C.ink],
    [rows.filter(r => r.urgent_at).length, 'Urgências', C.red],
    [undefinedCount, 'Planejamento a definir', C.muted]
  ];
  const gap = 10, tileW = (W - gap * 3) / 4, tileY = doc.y;
  stats.forEach(([value, label, color], i) => {
    const x = M + i * (tileW + gap);
    doc.roundedRect(x, tileY, tileW, 58, 10).fill(C.bg);
    doc.font('Helvetica-Bold').fontSize(22).fillColor(color).text(String(value), x + 14, tileY + 10, { lineBreak: false });
    doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(label, x + 14, tileY + 38, { width: tileW - 20, lineBreak: false });
  });
  doc.y = tileY + 74;

  const explanation = scope === 'all'
    ? 'Inclui o planejamento do ano, pedidos ainda sem ano definido e urgências de qualquer ano.'
    : scope === 'urgent' ? 'Urgências de qualquer ano, inclusive pedidos ainda sem planejamento.'
      : scope === 'undefined' ? 'Pedidos sem ano ou semestre definidos.'
        : `Pedidos com atendimento previsto para o ${scope === 'first' ? '1º' : '2º'} semestre de ${year}.`;
  lines(explanation + ' Somente aprovados em aberto, na ordem: urgência, gravidade e pedido mais antigo. O planejamento é uma previsão.', { size: 8.5, color: C.muted, gap: 3 });
  doc.y += 14;

  // ---------- Grupos e cartões ----------
  let position = 0;
  for (const group of groups.filter(g => g.rows.length)) {
    section = null; card = null;
    ensure(110);
    const tone = groupTone(group.title);
    section = { title: group.title.replace(/\s*—\s*/g, ' · '), tone };
    const y = doc.y;
    doc.circle(M + 5, y + 7, 5).fill(tone.color);
    doc.font('Helvetica-Bold').fontSize(13).fillColor(C.ink).text(section.title, M + 17, y);
    const tw = doc.widthOfString(section.title);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(tone.color)
      .text(`${group.rows.length} pedido${group.rows.length === 1 ? '' : 's'}`, M + 26 + tw, y + 3, { lineBreak: false });
    doc.moveTo(M, y + 22).lineTo(M + W, y + 22).lineWidth(1).strokeColor(tone.color).stroke();
    doc.y = y + 34;

    for (const row of group.rows) {
      ensure(96);
      position += 1;
      const accent = row.urgent_at || row.issue_severity === 'Critica' ? C.red : tone.color;
      card = { top: doc.y, color: accent };
      const x = M + 16, w = W - 16;
      let cy = doc.y;

      // número + igreja + situação
      doc.font('Helvetica-Bold').fontSize(9).fillColor(C.muted).text(String(position).padStart(2, '0'), x, cy + 2, { lineBreak: false });
      const status = statusLabel(row.status);
      doc.font('Helvetica-Bold').fontSize(8);
      const sw = doc.widthOfString(status) + 16;
      doc.roundedRect(M + W - sw, cy, sw, 16, 8).fill(C.bg);
      doc.fillColor(C.text).text(status, M + W - sw + 8, cy + 4.5, { lineBreak: false });
      doc.font('Helvetica-Bold').fontSize(12.5).fillColor(C.ink)
        .text(row.church_name || 'Igreja não informada', x + 20, cy, { width: w - 20 - sw - 10, lineBreak: false, ellipsis: true });
      cy += 18;

      const meta = [
        `Igreja ${row.church_code || '—'}`,
        row.public_code || row.protocol || 'OS —',
        row.city, row.district ? 'Polo ' + row.district : null
      ].filter(Boolean).join('   ·   ');
      doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text(meta, x + 20, cy, { width: w - 20, lineBreak: false, ellipsis: true });
      cy += 17;

      // etiquetas
      let cx = x + 20;
      const period = row.planning_year
        ? `${row.planning_year} · ${row.planning_semester ? row.planning_semester + 'º semestre' : 'semestre a definir'}`
        : 'Ano a definir';
      cx += chip(period, cx, cy, { color: C.brand, soft: C.brand50 }) + 6;
      if (row.urgent_at) cx += chip('Urgente', cx, cy, { color: C.red, soft: C.red50 }) + 6;
      if (SEVERITY[row.issue_severity]) {
        const hot = ['Critica', 'Alta'].includes(row.issue_severity);
        cx += chip(SEVERITY[row.issue_severity], cx, cy, hot ? { color: '#9A5B00', soft: C.amber50 } : { color: C.muted, soft: C.bg }) + 6;
      }
      if (Number(row.days_waiting) >= 30) chip(`Parado há ${row.days_waiting} dias`, cx, cy, { color: C.muted, soft: C.bg });
      doc.y = cy + 24;

      if (row.urgent_at && row.urgent_reason) {
        lines('Motivo da urgência: ' + row.urgent_reason, { x: x + 20, w: w - 20, font: 'Helvetica-Bold', size: 9, color: C.red });
      }
      const block = (label, text) => {
        ensure(28);
        doc.font('Helvetica-Bold').fontSize(7).fillColor(C.muted).text(label.toUpperCase(), x + 20, doc.y + 3, { characterSpacing: 0.7 });
        doc.y += 2;
        lines(text, { x: x + 20, w: w - 20, size: 9.5, color: C.text });
      };
      if (row.church_needs) block('Necessidade da igreja', row.church_needs);
      if (row.public_technical_note) block('Mensagem da equipe técnica', row.public_technical_note);

      doc.y += 4;
      closeCardSegment();
      card = null;
      doc.y += 6;
      ensure(14);
      doc.moveTo(M, doc.y).lineTo(M + W, doc.y).lineWidth(0.6).strokeColor(C.line).stroke();
      doc.y += 14;
    }
    doc.y += 6;
  }

  if (!rows.length) {
    const y = doc.y;
    doc.roundedRect(M, y, W, 64, 12).fill(C.bg);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.ink).text('Nenhum pedido neste filtro', M, y + 18, { width: W, align: 'center' });
    doc.font('Helvetica').fontSize(9).fillColor(C.muted).text('Não há pedidos aprovados em aberto para o período escolhido.', M, y + 36, { width: W, align: 'center' });
  }

  // ---------- Rodapé em todas as páginas ----------
  const pages = doc.bufferedPageRange();
  for (let i = pages.start; i < pages.start + pages.count; i++) {
    doc.switchToPage(i);
    const keep = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const fy = doc.page.height - 34;
    doc.moveTo(M, fy - 10).lineTo(M + W, fy - 10).lineWidth(0.6).strokeColor(C.line).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(C.muted)
      .text(`Igreja Cristã Maranata · Triagem de Sonorização · Emitido em ${date}`, M, fy, { width: W - 60, lineBreak: false })
      .text(`Página ${i - pages.start + 1} de ${pages.count}`, M, fy, { width: W, align: 'right', lineBreak: false });
    doc.page.margins.bottom = keep;
  }
}

module.exports = { drawPrioritiesPdf };
