// Comprovante de recebimento do pedido (baixado pelo pastor logo após enviar).
// Identidade do painel: azul #2147C6, âmbar #E09A12, logo oficial da ICM.
const fs = require('fs');
const path = require('path');

const C = {
  brand: '#2147C6', brand50: '#EEF2FE', amber: '#E09A12', amber50: '#FDF4E3',
  ink: '#0E1630', text: '#2A3350', muted: '#667090', line: '#E4E8F1', bg: '#F3F5F9',
  green: '#0F9D6B', green50: '#E6F6EF'
};
const NEED = { Manutencao: 'Manutenção', Aquisicao: 'Aquisição', Instalacao: 'Instalação' };
const LOGO = path.join(__dirname, '..', 'public', 'images', 'logo-icm-oficial.png');
const TZ = 'America/Recife';

function when(date) {
  const d = new Date(date);
  const day = d.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  return { day, time };
}

function drawReceiptPdf(doc, request, options = {}) {
  const M = 48;
  const W = doc.page.width - M * 2;
  const val = (v) => (v === null || v === undefined || String(v).trim() === '' ? '—' : String(v).trim());
  const code = val(request.public_code || request.protocol);
  const received = when(request.created_at || new Date());
  const siteUrl = String(options.siteUrl || '').replace(/\/+$/, '');
  const trackUrl = siteUrl ? `${siteUrl}/os/acompanhar?codigo=${encodeURIComponent(code)}` : '';

  // ---------- Cabeçalho: logo oficial + identificação do documento ----------
  let y = 40;
  if (fs.existsSync(LOGO)) doc.image(LOGO, M, y, { height: 34 });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(C.muted)
    .text('COMPROVANTE DE RECEBIMENTO', M, y + 2, { width: W, align: 'right', characterSpacing: 1 });
  doc.font('Helvetica').fontSize(9).fillColor(C.text)
    .text('Triagem de Sonorização · Pernambuco', M, y + 16, { width: W, align: 'right' });
  y += 52;
  // faixa da marca: azul com um trecho âmbar (a "onda" do som)
  doc.rect(M, y, W, 3).fill(C.brand);
  doc.rect(M + W * 0.62, y, W * 0.1, 3).fill(C.amber);
  y += 30;

  // ---------- Confirmação ----------
  doc.circle(M + 17, y + 17, 17).fill(C.green50);
  doc.save().lineWidth(2.6).strokeColor(C.green).lineCap('round').lineJoin('round')
    .moveTo(M + 9.5, y + 17.5).lineTo(M + 15, y + 23).lineTo(M + 25, y + 11.5).stroke().restore();
  doc.font('Helvetica-Bold').fontSize(24).fillColor(C.ink).text('Pedido recebido', M + 48, y + 1);
  doc.font('Helvetica').fontSize(10.5).fillColor(C.text)
    .text(`Recebemos o pedido de sonorização da sua igreja em ${received.day}, às ${received.time}.`, M + 48, y + 30, { width: W - 48 });
  y += 70;

  // ---------- Código de acompanhamento ----------
  const cardH = 96;
  doc.roundedRect(M, y, W, cardH, 14).fill(C.brand50);
  doc.roundedRect(M, y, 5, cardH, 2.5).fill(C.brand);
  doc.font('Helvetica-Bold').fontSize(8).fillColor(C.brand)
    .text('CÓDIGO DE ACOMPANHAMENTO', M + 24, y + 18, { characterSpacing: 1.2 });
  doc.font('Courier-Bold').fontSize(27).fillColor(C.ink)
    .text(code, M + 24, y + 36, { width: W - 48, characterSpacing: 1, lineBreak: false });
  doc.font('Helvetica').fontSize(9.5).fillColor(C.text)
    .text('Guarde este código: é com ele que você acompanha o pedido. Não é preciso senha.', M + 24, y + 70, { width: W - 48 });
  y += cardH + 22;

  // ---------- Dados do pedido (grade 2 colunas) ----------
  doc.font('Helvetica-Bold').fontSize(11).fillColor(C.ink).text('Dados do pedido', M, y);
  y += 22;
  const fields = [
    ['Igreja', request.church_name],
    ['Código da igreja', request.church_code],
    ['Cidade', request.city],
    ['Pastor responsável', request.pastor_name],
    ['Tipo de necessidade', NEED[request.sound_need_type] || request.sound_need_type],
    ['Preenchido por', request.requester_name],
    ['Protocolo interno', request.protocol],
    ['Recebido em', `${received.day} às ${received.time}`]
  ].filter((f, i) => i < 2 || (f[1] !== undefined && f[1] !== null && String(f[1]).trim() !== ''));
  const colW = (W - 20) / 2;
  for (let i = 0; i < fields.length; i += 2) {
    let rowH = 0;
    [fields[i], fields[i + 1]].forEach((f, j) => {
      if (!f) return;
      const x = M + j * (colW + 20);
      doc.font('Helvetica').fontSize(8).fillColor(C.muted).text(f[0].toUpperCase(), x, y, { width: colW, characterSpacing: 0.6 });
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.ink);
      const h = doc.heightOfString(val(f[1]), { width: colW });
      doc.text(val(f[1]), x, y + 12, { width: colW });
      rowH = Math.max(rowH, 12 + h);
    });
    y += rowH + 6;
    doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.6).strokeColor(C.line).stroke();
    y += 8;
  }
  y += 14;

  // ---------- O que acontece agora (etapas) ----------
  doc.font('Helvetica-Bold').fontSize(11).fillColor(C.ink).text('O que acontece agora', M, y);
  y += 24;
  const steps = ['Recebido', 'Em análise', 'Aprovado', 'Aberto no COMBENS', 'Concluído'];
  const stepW = W / steps.length;
  doc.moveTo(M + stepW / 2, y + 7).lineTo(M + W - stepW / 2, y + 7).lineWidth(2).strokeColor(C.line).stroke();
  steps.forEach((s, i) => {
    const cx = M + stepW * i + stepW / 2;
    if (i === 0) {
      doc.circle(cx, y + 7, 8).fill(C.brand);
      doc.circle(cx, y + 7, 3).fill('#FFFFFF');
    } else {
      doc.circle(cx, y + 7, 7).lineWidth(2).fillAndStroke('#FFFFFF', C.line);
    }
    doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(i === 0 ? C.brand : C.muted)
      .text(s, cx - stepW / 2, y + 22, { width: stepW, align: 'center' });
  });
  y += 42;
  doc.font('Helvetica').fontSize(9.5).fillColor(C.text)
    .text('A equipe técnica avalia as fotos e o vídeo. Se precisar de mais alguma informação, ela pede pelo acompanhamento e pelo WhatsApp informado no pedido.', M, y, { width: W });
  y = doc.y + 18;

  // ---------- Como acompanhar ----------
  const howH = trackUrl ? 104 : 82;
  doc.roundedRect(M, y, W, howH, 12).fill(C.bg);
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.ink).text('Como acompanhar', M + 18, y + 14);
  const how = [
    siteUrl ? `Acesse ${siteUrl.replace(/^https?:\/\//, '')} e clique em “Acompanhar pedido”.` : 'Abra o site do pedido e clique em “Acompanhar pedido”.',
    'Digite o código de acompanhamento acima.',
    'Veja a etapa atual e responda à equipe, se ela pedir algum ajuste.'
  ];
  how.forEach((t, i) => {
    const ly = y + 34 + i * 15;
    doc.circle(M + 25, ly + 4.5, 6).fill(C.brand);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text(String(i + 1), M + 19, ly + 1.5, { width: 12, align: 'center' });
    doc.font('Helvetica').fontSize(9.5).fillColor(C.text).text(t, M + 38, ly, { width: W - 56, lineBreak: false });
  });
  if (trackUrl) {
    doc.font('Helvetica').fontSize(8.5).fillColor(C.brand)
      .text('Link direto: ' + trackUrl, M + 18, y + howH - 20, { width: W - 36, link: trackUrl, underline: false, lineBreak: false, ellipsis: true });
  }
  y += howH + 14;

  // ---------- Observação ----------
  doc.roundedRect(M, y, W, 44, 10).fill(C.amber50);
  doc.rect(M, y, 4, 44).fill(C.amber);
  doc.font('Helvetica').fontSize(9).fillColor('#6B4600')
    .text('Este documento confirma apenas o recebimento do pedido. A aprovação e o atendimento dependem da avaliação da equipe técnica de sonorização.', M + 16, y + 10, { width: W - 32 });

  // ---------- Rodapé ----------
  const keep = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const fy = doc.page.height - 36;
  doc.moveTo(M, fy - 10).lineTo(M + W, fy - 10).lineWidth(0.6).strokeColor(C.line).stroke();
  doc.font('Helvetica').fontSize(8).fillColor(C.muted)
    .text('Igreja Cristã Maranata · Triagem de Sonorização · Pernambuco', M, fy, { width: W / 1.5, lineBreak: false })
    .text(code, M, fy, { width: W, align: 'right', lineBreak: false });
  doc.page.margins.bottom = keep;
}

module.exports = { drawReceiptPdf };
