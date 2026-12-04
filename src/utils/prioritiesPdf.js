const { statusLabel } = require('./status');
const { attentionReason, PRIORITY_SCOPES } = require('./planning');

function drawPrioritiesPdf(doc, { year, scope, rows, groups, issuedAt = new Date() }) {
  const ink = '#152A45', muted = '#617087', blue = '#2457A6', red = '#A52E38';
  const left = 42, width = doc.page.width - 84;
  const date = issuedAt.toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', dateStyle: 'short', timeStyle: 'short' });
  let section = '';
  let currentRequest = '';
  const header = () => {
    doc.rect(0, 0, doc.page.width, 83).fill(ink);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#9FB9DC').text('ICM PERNAMBUCO  /  PLANEJAMENTO DE ATENDIMENTO', left, 19);
    doc.fontSize(22).fillColor('#FFFFFF').text('Prioridades de Sonorização', left, 36);
    doc.font('Helvetica').fontSize(9).fillColor('#DCE6F2').text(`${year}  |  ${PRIORITY_SCOPES[scope]}`, left, 64);
    doc.y = 103;
  };
  header();
  const newPage = () => {
    doc.addPage(); header();
    if (section) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor(blue).text(section + ' (continuação)', left, doc.y);
      doc.y += 12;
    }
    if (currentRequest) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(ink).text(currentRequest, left, doc.y, { width });
      doc.y += 10;
    }
  };
  const ensure = height => { if (doc.y + height > doc.page.height - 58) newPage(); };
  // Desenha linha a linha: notas extensas continuam na página seguinte sem corte.
  const paragraph = (text, { bold = false, size = 9.5, color = ink } = {}) => {
    const font = bold ? 'Helvetica-Bold' : 'Helvetica';
    for (const source of String(text || '').replace(/\r/g, '').split('\n')) {
      const words = source.split(/\s+/).filter(Boolean);
      const lines = []; let line = '';
      doc.font(font).fontSize(size);
      for (const word of words) {
        // Fragmenta também códigos/URLs longos sem espaços.
        let part = '';
        for (const char of word) {
          if (doc.widthOfString(part + char) > width) { if (line) { lines.push(line); line = ''; } lines.push(part); part = ''; }
          part += char;
        }
        const candidate = line ? line + ' ' + part : part;
        if (doc.widthOfString(candidate) > width) { lines.push(line); line = part; } else line = candidate;
      }
      if (line || !words.length) lines.push(line);
      for (const value of lines) {
        ensure(size + 6);
        const y = doc.y;
        doc.font(font).fontSize(size).fillColor(color).text(value, left, y, { lineBreak: false });
        doc.y = y + size + 4;
      }
    }
  };
  const stats = [
    [rows.length, 'PEDIDOS APROVADOS'],
    [new Set(rows.map(r => r.church_code || r.church_name)).size, 'IGREJAS'],
    [rows.filter(r => r.urgent_at).length, 'URGÊNCIAS']
  ];
  stats.forEach(([value, label], index) => {
    const x = left + index * (width + 12) / 3;
    doc.roundedRect(x, 103, (width - 24) / 3, 57, 7).fill('#EDF2F8');
    doc.font('Helvetica-Bold').fontSize(21).fillColor(index === 2 ? red : ink).text(String(value), x + 12, 112, { lineBreak: false });
    doc.fontSize(7).fillColor(muted).text(label, x + 12, 141, { lineBreak: false });
  });
  doc.y = 174;
  const explanation = scope === 'all'
    ? 'Ano completo: inclui o planejamento do ano selecionado, pedidos sem ano definido e urgências de qualquer ano.'
    : scope === 'urgent' ? 'Urgências de qualquer ano, incluindo pedidos que ainda não têm planejamento definido.'
      : scope === 'undefined' ? 'Pedidos sem ano ou semestre definidos, dentro do ano consultado ou ainda sem ano de atendimento.'
        : `Pedidos com atendimento previsto para o ${scope === 'first' ? '1º' : '2º'} semestre de ${year}, incluindo os urgentes desse período.`;
  paragraph(explanation, { size: 9, color: muted });
  paragraph('Somente aprovados em aberto. Ordem: urgência, gravidade e antiguidade. O planejamento é uma previsão de atendimento.', { size: 9, color: muted });
  doc.y += 14;
  let position = 0;
  for (const group of groups.filter(g => g.rows.length)) {
    section = ''; currentRequest = '';
    ensure(95);
    section = group.title.replace(/—/g, '-');
    doc.rect(left, doc.y, width, 27).fill('#E8EFF8');
    doc.font('Helvetica-Bold').fontSize(11).fillColor(blue).text(`${section}  (${group.rows.length})`, left + 10, doc.y + 8, { lineBreak: false });
    doc.y += 25;
    for (const row of group.rows) {
      currentRequest = '';
      ensure(120);
      currentRequest = `${row.church_name || 'Igreja'} / ${row.public_code || row.protocol || '-'} (continuação)`;
      doc.y += 12;
      paragraph(`${++position}. ${row.church_name || 'Igreja não informada'}`, { bold: true, size: 12 });
      paragraph(`Código da igreja: ${row.church_code || '-'}  |  OS: ${row.public_code || row.protocol || '-'}`, { size: 8.5, color: muted });
      paragraph(`Polo: ${row.district || 'Não informado'}  |  Área: ${row.area || 'Não informada'}`, { size: 9, color: muted });
      paragraph(`Planejamento: ${row.planning_year || 'Ano a definir'} / ${row.planning_semester ? row.planning_semester + 'º semestre' : 'semestre a definir'}  |  ${statusLabel(row.status)}`, { size: 9, color: muted });
      doc.y += 4;
      paragraph('Atenção: ' + attentionReason(row), { bold: true, size: 9, color: row.urgent_at ? red : blue });
      if (row.church_needs) paragraph('Necessidade: ' + row.church_needs);
      if (row.public_technical_note) paragraph('Equipe técnica: ' + row.public_technical_note);
      ensure(12);
      doc.y += 7;
      doc.moveTo(left, doc.y).lineTo(left + width, doc.y).strokeColor('#DCE4EF').lineWidth(.6).stroke();
      doc.y += 9;
    }
  }
  if (!rows.length) paragraph('Nenhum pedido aprovado em aberto para este filtro.', { bold: true });
  const pages = doc.bufferedPageRange();
  for (let i = pages.start; i < pages.start + pages.count; i++) {
    doc.switchToPage(i);
    doc.font('Helvetica').fontSize(8).fillColor(muted);
    doc.text(`Emitido em ${date} (horário de Brasília)`, left, doc.page.height - 36, { lineBreak: false });
    doc.text(`${i + 1} / ${pages.count}`, doc.page.width - 80, doc.page.height - 36, { lineBreak: false });
  }
}
module.exports = { drawPrioritiesPdf };
