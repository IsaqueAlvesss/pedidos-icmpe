// Desenha o PDF da OS de sonorização com a identidade do painel
// (azul #2147C6, âmbar #E09A12, cards arredondados).
const fs = require('fs');
const path = require('path');
const { statusLabel, severityInfo } = require('./status');

const C = {
  brand: '#2147C6', brand50: '#EEF2FE', amber: '#E09A12', amber50: '#FDF4E3',
  ink: '#0E1630', text: '#2A3350', muted: '#667090', line: '#E4E8F1', bg: '#F3F5F9',
  green: '#0F9D6B', green50: '#E6F6EF', red: '#D93A3A', red50: '#FCEBEB'
};
const NEED = { Manutencao: 'Manutenção', Aquisicao: 'Aquisição', Instalacao: 'Instalação' };
const SEV_COLOR = { critical: C.red, high: C.amber, medium: C.brand, low: C.muted };
const AUTHOR = { pastor: 'Pastor', admin: 'Equipe', revisor: 'Equipe', system: 'Sistema', sistema: 'Sistema' };

function drawOsPdf(doc, { request, checklist, files, updates, uploadDir, formatDateTime }) {
  const M = 42;
  const W = doc.page.width - M * 2;
  const bottom = () => doc.page.height - M - 24;
  const ensure = (h) => { if (doc.y + h > bottom()) { doc.addPage(); doc.y = M; } };
  const val = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));

  // Rodapé em todas as páginas
  const footer = () => {
    const y = doc.page.height - M + 6;
    const keepY = doc.y;
    const keepBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.save().font('Helvetica').fontSize(8).fillColor(C.muted)
      .text(`${val(request.public_code || request.protocol)} · Triagem de Sonorização · ICM Pernambuco`, M, y, { width: W / 2, lineBreak: false })
      .text(`Gerado em ${formatDateTime(new Date())}`, M + W / 2, y, { width: W / 2, align: 'right', lineBreak: false })
      .restore();
    doc.page.margins.bottom = keepBottom;
    doc.x = M;
    doc.y = keepY;
  };
  doc.on('pageAdded', footer);
  footer();

  // ---------- Cabeçalho ----------
  doc.rect(0, 0, doc.page.width, 128).fill(C.brand);
  // marca: onda sonora com a "falha" em âmbar
  [6, 13, 2, 9].forEach((h, i) => {
    doc.roundedRect(M + i * 6.5, 40 - h, 3.6, h * 2, 1.8).fill(i === 2 ? C.amber : '#FFFFFF');
  });
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF').text('Triagem de Sonorização', M + 34, 30);
  doc.font('Helvetica').fontSize(9).fillColor('#C9D4FA').text('Igreja Cristã Maranata · Pernambuco', M + 34, 43);

  doc.font('Helvetica-Bold').fontSize(20).fillColor('#FFFFFF')
    .text(val(request.church_name), M, 70, { width: W - 150, lineBreak: false, ellipsis: true });
  doc.font('Helvetica').fontSize(10).fillColor('#DCE4FD')
    .text(`${val(request.public_code)}  ·  Protocolo ${val(request.protocol)}  ·  Recebida em ${formatDateTime(request.created_at)}`, M, 98, { width: W - 150 });

  // etiqueta da etapa
  const label = statusLabel(request.status);
  doc.font('Helvetica-Bold').fontSize(9);
  const pw = doc.widthOfString(label) + 22;
  doc.roundedRect(M + W - pw, 72, pw, 22, 11).fill('#FFFFFF');
  doc.fillColor(C.brand).text(label, M + W - pw, 79, { width: pw, align: 'center' });

  doc.y = 150;

  // ---------- Helpers ----------
  const section = (title) => {
    ensure(46);
    doc.moveDown(0.6);
    const y = doc.y;
    doc.rect(M, y + 2, 3, 12).fill(C.amber);
    doc.font('Helvetica-Bold').fontSize(12).fillColor(C.ink).text(title, M + 10, y);
    doc.y = y + 22;
  };

  const grid = (items, cols) => {
    const gap = 8;
    const cw = (W - gap * (cols - 1)) / cols;
    for (let i = 0; i < items.length; i += cols) {
      const row = items.slice(i, i + cols);
      const h = Math.max(...row.map(([, v]) => {
        doc.font('Helvetica-Bold').fontSize(10);
        return doc.heightOfString(val(v), { width: cw - 20 });
      })) + 30;
      ensure(h + gap);
      const y = doc.y;
      row.forEach(([k, v], j) => {
        const x = M + j * (cw + gap);
        doc.roundedRect(x, y, cw, h, 8).fill(C.bg);
        doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(k, x + 10, y + 8, { width: cw - 20 });
        doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text(val(v), x + 10, y + 20, { width: cw - 20 });
      });
      doc.y = y + h + gap;
    }
  };

  const box = (text, fill, border, color) => {
    doc.font('Helvetica').fontSize(10);
    const h = doc.heightOfString(val(text), { width: W - 28, lineGap: 2 }) + 22;
    ensure(h);
    const y = doc.y;
    doc.roundedRect(M, y, W, h, 8).fill(fill);
    if (border) doc.rect(M, y, 3, h).fill(border);
    doc.fillColor(color || C.ink).text(val(text), M + 14, y + 11, { width: W - 28, lineGap: 2 });
    doc.y = y + h + 6;
  };

  // ---------- Igreja e pastor ----------
  section('Igreja e pastor');
  grid([
    ['Código da igreja', request.church_code],
    ['Cidade', request.city],
    ['Polo', request.district],
    ['Pastor', request.pastor_name],
    ['Contato', request.contact],
    ['Preenchido por', request.requester_name]
  ], 3);

  // ---------- Problema relatado ----------
  section('Problema relatado');
  const sev = severityInfo(request.issue_severity);
  grid([
    ['Tipo de pedido', NEED[request.sound_need_type] || request.sound_need_type],
    ['Gravidade', sev.label],
    ['Frequência', request.issue_frequency],
    ['Situação atual', request.current_sound_status]
  ], 4);
  if (SEV_COLOR[sev.tone] && ['critical', 'high'].includes(sev.tone)) {
    box(`Gravidade ${sev.label.toLowerCase()} informada pelo pastor.`, sev.tone === 'critical' ? C.red50 : C.amber50, SEV_COLOR[sev.tone], C.ink);
  }
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.muted).text('Relato do pastor', M, doc.y + 2);
  doc.moveDown(0.3);
  box(request.description, C.bg, C.amber);
  if (request.church_needs) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.muted).text('O que a igreja precisa', M, doc.y + 2);
    doc.moveDown(0.3);
    box(request.church_needs, C.brand50, C.brand);
  }

  const equip = [['Mesa de som', request.equipment_console], ['Caixas / PA', request.equipment_speakers], ['Microfones', request.equipment_microphones]];
  if (equip.some(([, v]) => v)) grid(equip, 3);

  // ---------- Evidências ----------
  section('Evidências enviadas');
  const images = files.filter((f) => f.mime_type && f.mime_type.startsWith('image/'));
  const videos = files.filter((f) => f.mime_type && f.mime_type.startsWith('video/'));
  const others = files.filter((f) => !images.includes(f) && !videos.includes(f));
  grid([
    ['Fotos', String(images.length)],
    ['Vídeo', videos.length ? `${videos.length} arquivo(s) no sistema` : (request.video_link ? 'Link externo' : 'Não enviado')],
    ['Outros anexos', String(others.length)]
  ], 3);
  if (request.video_link) {
    ensure(20);
    doc.font('Helvetica').fontSize(9).fillColor(C.muted).text('Link do vídeo: ', M, doc.y, { continued: true })
      .fillColor(C.brand).text(request.video_link, { link: request.video_link, underline: true });
    doc.moveDown(0.5);
  }

  if (images.length) {
    const gap = 10;
    const cw = (W - gap * 2) / 3;
    const ih = cw * 0.75;
    ensure(ih + 24);
    const y = doc.y;
    images.slice(0, 3).forEach((file, i) => {
      const x = M + i * (cw + gap);
      doc.save().roundedRect(x, y, cw, ih, 8).clip();
      doc.rect(x, y, cw, ih).fill(C.bg);
      try {
        const src = file.file_data || path.join(uploadDir, path.basename(file.stored_name || ''));
        if (file.file_data || fs.existsSync(src)) doc.image(src, x, y, { cover: [cw, ih], align: 'center', valign: 'center' });
      } catch (e) { /* prévia indisponível */ }
      doc.restore();
      doc.font('Helvetica').fontSize(8).fillColor(C.muted)
        .text(`Foto ${i + 1}`, x, y + ih + 5, { width: cw, lineBreak: false, ellipsis: true });
    });
    doc.y = y + ih + 22;
    doc.x = M;
  }

  // ---------- Avaliação da equipe ----------
  if (request.planning_year || request.public_technical_note) {
    section('Planejamento de atendimento');
    if (request.planning_year) box('Prioridade de ' + request.planning_year + ' · ' + (request.planning_semester ? request.planning_semester + 'º semestre' : 'semestre a definir'), C.brand50, C.brand);
    if (request.public_technical_note) box(request.public_technical_note, C.bg, C.muted);
  }
  section('Avaliação da equipe');
  const checks = [
    ['Fotos e vídeo suficientes para avaliar', checklist.photos_ok],
    ['Igreja e pastor identificados', checklist.church_ok],
    ['Problema confirmado nas evidências', checklist.problem_ok]
  ];
  checks.forEach(([text, ok]) => {
    ensure(26);
    const y = doc.y;
    doc.roundedRect(M, y, W, 22, 6).fill(ok ? C.green50 : C.bg);
    doc.circle(M + 14, y + 11, 6).fill(ok ? C.green : C.line);
    if (ok) {
      doc.save().lineWidth(1.6).strokeColor('#FFFFFF')
        .moveTo(M + 11, y + 11).lineTo(M + 13.5, y + 13.5).lineTo(M + 17.5, y + 8.5).stroke().restore();
    }
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(ok ? '#075E40' : C.muted).text(text, M + 28, y + 6.5);
    doc.y = y + 26;
  });
  if (request.technical_opinion) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.muted).text('Parecer técnico', M, doc.y + 4);
    doc.moveDown(0.3);
    box(request.technical_opinion, C.brand50, C.brand);
  }
  if (request.adjustment_request) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(C.muted).text('Ajustes pedidos ao pastor', M, doc.y + 4);
    doc.moveDown(0.3);
    box(request.adjustment_request, C.amber50, C.amber);
  }
  grid([
    ['Aprovado por', request.approved_by_name],
    ['Código no COMBENS', request.combens_code],
    ['Aberto no COMBENS por', request.combens_by_name],
    ['Aberto em', request.combens_opened_at ? formatDateTime(request.combens_opened_at) : '-']
  ], 4);

  // ---------- Histórico ----------
  if (updates.length) {
    section('Histórico');
    updates.forEach((u) => {
      doc.font('Helvetica').fontSize(9.5);
      const h = doc.heightOfString(val(u.message), { width: W - 24 }) + 18;
      ensure(h + 4);
      const y = doc.y;
      doc.circle(M + 4, y + 5, 3.5).fill(u.author_type === 'pastor' ? C.amber : C.brand);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.ink)
        .text(`${AUTHOR[u.author_type] || val(u.author_type)} · ${val(u.author_name)}`, M + 16, y, { continued: true })
        .font('Helvetica').fillColor(C.muted).text(`   ${formatDateTime(u.created_at)}`);
      doc.font('Helvetica').fontSize(9.5).fillColor(C.text).text(val(u.message), M + 16, doc.y + 1, { width: W - 24 });
      doc.y += 6;
    });
  }
}

module.exports = { drawOsPdf };
