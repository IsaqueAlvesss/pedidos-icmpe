// Relatório do pedido para o pastor: o problema, o vídeo e as fotos, para a equipe avaliar junto com ele.
// Formato A5 (meia folha): aberto no celular pelo WhatsApp, o texto já fica legível sem zoom.
// Mostra só o que o pastor já vê no acompanhamento: nada de anotações internas, parecer ou checklist.
const fs = require('fs');
const path = require('path');
const { statusInfo, severityInfo, flowIndex } = require('./status');

const C = {
  brand: '#2147C6', brand50: '#EEF2FE', brandLine: '#C9D3EE', amber: '#E09A12', amber50: '#FDF4E3', amberInk: '#8A5800',
  ink: '#0E1630', text: '#2A3350', muted: '#667090', line: '#E4E8F1', bg: '#F3F5F9',
  green: '#0F9D6B', red: '#C2333F', red50: '#FCEBEC', redInk: '#9E2530', night: '#0E1630', wave: '#3A5BD9'
};
const LOGO = path.join(__dirname, '..', 'public', 'images', 'logo-icm-oficial.png');
const TZ = 'America/Recife';

const NEED = { Manutencao: 'Manutenção', Aquisicao: 'Aquisição', Instalacao: 'Instalação' };
const SOUND = { Funcionando: 'Funciona, com defeito', Parcial: 'Funciona só em parte', 'Sem som': 'Sem som', 'Nao informado': 'Não informado' };
const FREQ = { Sempre: 'Em todo culto', 'Alguns cultos': 'Em alguns cultos', Eventual: 'De vez em quando', 'Nao informado': 'Não informado' };
const SEV_LEVEL = { Baixa: 1, Media: 2, Alta: 3, Critica: 4 };
const SEV_COLOR = { critical: C.red, high: C.amber, medium: C.brand, low: C.muted };
const PHOTO_LABELS = ['A igreja', 'O equipamento', 'O defeito'];
const STEPS = ['Recebido', 'Em análise', 'Aprovado', 'Aberto no COMBENS', 'Concluído'];

// Etapa contada para o pastor ("pedido", no masculino, como no comprovante).
const STAGE = {
  new: { label: 'Recebido', color: C.brand, text: 'Recebemos o pedido. A equipe técnica vai avaliar as fotos e o vídeo.' },
  progress: { label: 'Em análise', color: C.brand, text: 'A equipe técnica está avaliando as fotos e o vídeo. Este relatório reúne tudo o que foi enviado, para conversarmos.' },
  waiting: { label: 'Aguardando sua resposta', color: C.amber, text: 'A equipe precisa de mais informações para continuar. O que falta está no fim deste relatório.' },
  approved: { label: 'Aprovado', color: C.green, text: 'O pedido foi aprovado na triagem. A equipe vai abrir o pedido no COMBENS.' },
  combens: { label: 'Aberto no COMBENS', color: C.green, text: 'O pedido já foi aberto no COMBENS.' },
  done: { label: 'Concluído', color: C.green, text: 'O atendimento foi concluído.' },
  rejected: { label: 'Indeferido', color: C.red, text: 'O pedido não foi aprovado na triagem. O motivo está no fim deste relatório.' }
};

// Texto digitado pode trazer emoji e símbolos que a fonte do PDF não tem: ficam de fora para não virar lixo.
const WIN_ANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
function clean(value) {
  if (value === null || value === undefined) return '';
  const text = String(value).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code === 10 || (code >= 32 && code < 127) || (code >= 160 && code <= 255) || WIN_ANSI_EXTRA.includes(ch)) out += ch;
  }
  return out.replace(/[ \u00A0]{2,}/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function when(date) {
  const d = new Date(date);
  if (!date || Number.isNaN(d.getTime())) return null;
  return {
    day: d.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }),
    short: d.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' }),
    time: d.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
  };
}

function duration(seconds) {
  const s = Math.round(Number(seconds));
  if (!Number.isFinite(s) || s <= 0) return '';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Etapa de 0 a 4 na linha "Recebido → Concluído"
function stageIndex(status) {
  const i = flowIndex(status);
  if (i <= 0) return 0;
  if (i <= 2) return 1;
  return Math.min(i - 1, STEPS.length - 1);
}

function slug(value) {
  return clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function pastorReportFilename(request) {
  const parts = ['Relatorio', slug(request.public_code || request.protocol) || 'pedido', slug(request.church_name)].filter(Boolean);
  return `${parts.join('-')}.pdf`;
}

function drawPastorReportPdf(doc, { request, photos = [], videos = [], siteUrl = '', uploadDir = '' }) {
  const PW = doc.page.width;
  const PH = doc.page.height;
  const M = 30;
  const W = PW - M * 2;
  const BOTTOM = PH - 46; // abaixo disso fica o rodapé
  const code = clean(request.public_code || request.protocol) || '-';
  const church = clean(request.church_name) || 'Igreja';
  const hasLogo = fs.existsSync(LOGO);
  const site = String(siteUrl || '').replace(/\/+$/, '');
  const trackUrl = site ? `${site}/os/acompanhar?codigo=${encodeURIComponent(code)}` : '';
  const status = statusInfo(request.status);
  const stage = STAGE[status.tone] || STAGE.new;

  // Uma linha só: corta com reticências o que não cabe (mede com a fonte já escolhida).
  const fit = (text, width) => {
    let value = String(text);
    if (doc.widthOfString(value) <= width) return value;
    while (value.length > 1 && doc.widthOfString(`${value}…`) > width) value = value.slice(0, -1);
    return `${value.trimEnd()}…`;
  };

  // Link numa linha só: o texto cortado para caber e a área clicável do tamanho do texto.
  const linkLine = (url, x, y, width) => {
    const label = fit(url, width);
    doc.text(label, x, y, { lineBreak: false });
    doc.link(x, y - 1, doc.widthOfString(label), doc.currentLineHeight() + 2, url);
  };

  // ---------- Páginas ----------
  const shortHeader = () => {
    const y = 24;
    if (hasLogo) doc.image(LOGO, M, y, { height: 16 });
    doc.font('Helvetica-Bold').fontSize(8).fillColor(C.ink);
    const label = fit(`${code}  ·  ${church}`, W - 80);
    doc.text(label, M + W - doc.widthOfString(label), y + 4, { lineBreak: false });
    doc.moveTo(M, y + 26).lineTo(M + W, y + 26).lineWidth(0.6).strokeColor(C.line).stroke();
    doc.y = y + 42;
  };
  const newPage = () => { doc.addPage(); shortHeader(); };
  const ensure = (h) => { if (doc.y + h > BOTTOM) newPage(); };

  // Quebra o texto em linhas que cabem na largura (palavras enormes, como links, também quebram).
  const wrap = (text, width, font, size) => {
    doc.font(font).fontSize(size);
    const out = [];
    for (const paragraph of clean(text).split('\n')) {
      if (!paragraph) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
      let line = '';
      for (let word of paragraph.split(' ').filter(Boolean)) {
        while (doc.widthOfString(word) > width) {
          let cut = word.length - 1;
          while (cut > 1 && doc.widthOfString(word.slice(0, cut)) > width) cut -= 1;
          if (line) { out.push(line); line = ''; }
          out.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        const candidate = line ? `${line} ${word}` : word;
        if (line && doc.widthOfString(candidate) > width) { out.push(line); line = word; } else line = candidate;
      }
      if (line) out.push(line);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  };

  const heading = (title, note, keepWith = 70) => {
    ensure(24 + keepWith);
    const y = doc.y + 8;
    doc.roundedRect(M, y + 1, 3.5, 13, 1.75).fill(C.amber);
    doc.font('Helvetica-Bold').fontSize(13).fillColor(C.ink).text(title, M + 11, y, { lineBreak: false });
    if (note) {
      const tw = doc.widthOfString(title);
      doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text(note, M + 11 + tw + 8, y + 3.8, { lineBreak: false });
    }
    doc.y = y + 24;
  };

  // Caixa de texto que continua na página seguinte quando o texto é longo.
  const textBox = (text, { fill = C.bg, bar = C.amber, title = '', titleColor = C.muted, color = C.text, size = 10.5 } = {}) => {
    const padX = 14;
    const padY = 11;
    const lh = size * 1.45;
    const lines = wrap(text, W - padX * 2 - 4, 'Helvetica', size);
    if (!lines.length) lines.push('-');
    let i = 0;
    let first = true;
    while (i < lines.length) {
      const head = first && title ? 17 : 0;
      const fits = () => Math.floor((BOTTOM - doc.y - padY * 2 - head - size) / lh) + 1;
      if (fits() < Math.min(lines.length - i, 3)) newPage();
      const chunk = lines.slice(i, i + Math.max(fits(), 1));
      const h = padY * 2 + head + (chunk.length - 1) * lh + size * 0.95;
      const x = M;
      const y = doc.y;
      doc.save();
      doc.roundedRect(x, y, W, h, 9).clip();
      doc.rect(x, y, W, h).fill(fill);
      if (bar) doc.rect(x, y, 3.5, h).fill(bar);
      doc.restore();
      if (head) {
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(titleColor)
          .text(title.toUpperCase(), x + padX + 3, y + padY, { lineBreak: false, characterSpacing: 0.7 });
      }
      chunk.forEach((line, k) => {
        doc.font('Helvetica').fontSize(size).fillColor(color).text(line, x + padX + 3, y + padY + head + k * lh, { lineBreak: false });
      });
      doc.y = y + h + 8;
      i += chunk.length;
      first = false;
    }
  };

  // ---------- Cabeçalho da primeira página ----------
  let y = 28;
  if (hasLogo) doc.image(LOGO, M, y, { height: 24 });
  doc.font('Helvetica-Bold').fontSize(7).fillColor(C.muted)
    .text('RELATÓRIO DO PEDIDO', M, y + 2, { width: W, align: 'right', characterSpacing: 1, lineBreak: false });
  doc.font('Helvetica').fontSize(8.5).fillColor(C.text)
    .text('Triagem de Sonorização · Pernambuco', M, y + 13, { width: W, align: 'right', lineBreak: false });
  y += 38;
  doc.rect(M, y, W, 3).fill(C.brand);
  doc.rect(M + W * 0.62, y, W * 0.1, 3).fill(C.amber);
  y += 20;

  doc.font('Helvetica-Bold').fontSize(20);
  const titleH = Math.min(doc.heightOfString(church, { width: W }), 50);
  doc.fillColor(C.ink).text(church, M, y, { width: W, height: 50, ellipsis: true });
  y += titleH + 3;
  const pastor = clean(request.pastor_name);
  const meta = [
    clean(request.city),
    clean(request.district) ? `Polo ${clean(request.district)}` : '',
    pastor ? (/^(pr\.?|pastor)\s/i.test(pastor) ? pastor : `Pastor ${pastor}`) : ''
  ].filter(Boolean).join('  ·  ');
  if (meta) {
    doc.font('Helvetica').fontSize(9.5).fillColor(C.muted).text(meta, M, y, { width: W });
    y = doc.y;
  }
  doc.y = y + 14;

  // ---------- Situação do pedido ----------
  {
    const rejected = status.tone === 'rejected';
    const sent = when(request.created_at);
    const by = clean(request.requester_name);
    const sentLine = sent ? `Enviado em ${sent.day} às ${sent.time}${by ? ` por ${by}` : ''}` : '';
    doc.font('Helvetica').fontSize(10);
    const msgH = doc.heightOfString(stage.text, { width: W - 28, lineGap: 2 });
    const progressH = rejected ? 0 : 46;
    const h = 62 + progressH + msgH + 14;
    ensure(h);
    const x = M;
    const top = doc.y;
    doc.roundedRect(x, top, W, h, 12).fill(C.brand50);
    doc.font('Helvetica-Bold').fontSize(7).fillColor(C.brand).text('PEDIDO', x + 14, top + 14, { characterSpacing: 1, lineBreak: false });
    doc.font('Courier-Bold').fontSize(17).fillColor(C.ink).text(code, x + 14, top + 24, { lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(8.5);
    const chipW = doc.widthOfString(stage.label) + 20;
    doc.roundedRect(x + W - 14 - chipW, top + 17, chipW, 20, 10).fill(stage.color);
    doc.fillColor('#FFFFFF').text(stage.label, x + W - 14 - chipW, top + 23.5, { width: chipW, align: 'center', lineBreak: false });
    if (sentLine) {
      doc.font('Helvetica').fontSize(8.5).fillColor(C.muted)
        .text(fit(sentLine, W - 28), x + 14, top + 46, { lineBreak: false });
    }
    let cy = top + 64;
    if (!rejected) {
      const current = stageIndex(request.status);
      const step = (W - 28) / STEPS.length;
      const px = x + 14;
      const lineY = cy + 7;
      doc.moveTo(px + step / 2, lineY).lineTo(px + W - 28 - step / 2, lineY).lineWidth(2).strokeColor(C.brandLine).stroke();
      if (current > 0) doc.moveTo(px + step / 2, lineY).lineTo(px + step / 2 + step * current, lineY).lineWidth(2).strokeColor(C.brand).stroke();
      STEPS.forEach((label, i) => {
        const cx = px + step * i + step / 2;
        if (i < current) {
          doc.circle(cx, lineY, 6.5).fill(C.brand);
          doc.save().lineWidth(1.5).strokeColor('#FFFFFF').lineCap('round').lineJoin('round')
            .moveTo(cx - 3, lineY + 0.2).lineTo(cx - 0.8, lineY + 2.4).lineTo(cx + 3.2, lineY - 2.2).stroke().restore();
        } else if (i === current) {
          doc.circle(cx, lineY, 7.5).fill(status.tone === 'waiting' ? C.amber : C.brand);
          doc.circle(cx, lineY, 2.8).fill('#FFFFFF');
        } else {
          doc.circle(cx, lineY, 5.8).lineWidth(1.6).fillAndStroke('#FFFFFF', C.brandLine);
        }
        doc.font(i === current ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.2).fillColor(i <= current ? C.brand : C.muted)
          .text(label, cx - step / 2 + 1, lineY + 12, { width: step - 2, align: 'center' });
      });
      cy += progressH;
    }
    doc.font('Helvetica').fontSize(10).fillColor(C.text).text(stage.text, x + 14, cy, { width: W - 28, lineGap: 2 });
    doc.y = top + h + 12;
  }

  // ---------- Resumo ----------
  {
    const sev = severityInfo(request.issue_severity);
    const items = [
      { label: 'Precisa de', value: NEED[request.sound_need_type] || clean(request.sound_need_type) || '-' },
      { label: 'Som hoje', value: SOUND[request.current_sound_status] || clean(request.current_sound_status) || '-' },
      { label: 'Acontece', value: FREQ[request.issue_frequency] || clean(request.issue_frequency) || '-' },
      { label: 'Gravidade', value: request.issue_severity ? sev.label : '-', level: SEV_LEVEL[request.issue_severity] || 0, color: SEV_COLOR[sev.tone] }
    ];
    const gap = 8;
    const tw = (W - gap) / 2;
    const th = 46;
    for (let i = 0; i < items.length; i += 2) {
      ensure(th + gap);
      const top = doc.y;
      items.slice(i, i + 2).forEach((item, j) => {
        const x = M + j * (tw + gap);
        doc.roundedRect(x, top, tw, th, 9).fill(C.bg);
        doc.font('Helvetica-Bold').fontSize(7).fillColor(C.muted)
          .text(item.label.toUpperCase(), x + 12, top + 10, { characterSpacing: 0.6, lineBreak: false });
        let vx = x + 12;
        if (item.level) {
          [4, 6.5, 9, 11.5].forEach((bh, k) => {
            doc.roundedRect(vx + k * 4.6, top + 35.5 - bh, 3, bh, 1).fill(k < item.level ? item.color : C.line);
          });
          vx += 24;
        }
        doc.font('Helvetica-Bold').fontSize(10.5).fillColor(item.level ? item.color : C.ink);
        doc.text(fit(item.value, x + tw - 10 - vx), vx, top + 25, { lineBreak: false });
      });
      doc.y = top + th + gap;
    }
  }

  // ---------- O problema ----------
  heading('O problema', 'como foi descrito no pedido');
  textBox(request.description || 'Sem descrição.', { fill: C.bg, bar: C.amber });
  if (clean(request.church_needs)) {
    heading('O que a igreja precisa');
    textBox(request.church_needs, { fill: C.brand50, bar: C.brand });
  }

  // ---------- Vídeo ----------
  const externalLink = /^https?:\/\//i.test(String(request.video_link || '').trim()) ? String(request.video_link).trim() : '';
  if (videos.length || externalLink) {
    heading(videos.length + (externalLink ? 1 : 0) > 1 ? 'Vídeos' : 'Vídeo', '', videos.length ? Math.round(W * 9 / 16) + 46 : 58);
    videos.forEach((video) => {
      if (!video.available || !video.url) {
        textBox('O vídeo deste pedido não está mais disponível no sistema.', { fill: C.bg, bar: C.muted, color: C.muted });
        return;
      }
      const bw = W;
      const bh = Math.round(W * 9 / 16);
      ensure(bh + 46);
      const x = M;
      const top = doc.y;
      let cover = null;
      if (video.cover && video.cover.image_data) {
        try { cover = doc.openImage(video.cover.image_data); } catch (e) { cover = null; }
      }
      doc.save();
      doc.roundedRect(x, top, bw, bh, 12).clip();
      doc.rect(x, top, bw, bh).fill(C.night);
      if (cover) {
        // Fundo: a própria capa, ampliada e escurecida; na frente, o quadro inteiro (vídeo em pé também cabe).
        doc.image(cover, x, top, { cover: [bw, bh], align: 'center', valign: 'center' });
        doc.fillOpacity(0.62).rect(x, top, bw, bh).fill(C.night).fillOpacity(1);
        doc.image(cover, x, top, { fit: [bw, bh], align: 'center', valign: 'center' });
      } else {
        // Sem capa: a onda sonora da marca, com o trecho "falhando" em âmbar.
        const bars = 44;
        const step = (bw - 48) / bars;
        for (let i = 0; i < bars; i += 1) {
          const inGap = i >= 19 && i <= 25;
          const base = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21));
          const barH = inGap ? (i % 2 ? 3 : 6) : Math.max(8, base * 76);
          doc.roundedRect(x + 24 + i * step, top + bh / 2 - 8 - barH / 2, step * 0.5, barH, step * 0.25).fill(inGap ? C.amber : C.wave);
        }
      }
      doc.fillOpacity(0.72).rect(x, top + bh - 34, bw, 34).fill(C.night).fillOpacity(1);
      const cx = x + bw / 2;
      const cy = top + bh / 2 - 10;
      doc.circle(cx, cy, 25).fill('#FFFFFF');
      doc.polygon([cx - 7.5, cy - 11.5], [cx - 7.5, cy + 11.5], [cx + 12.5, cy]).fill(C.brand);
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#FFFFFF')
        .text('Toque para assistir ao vídeo', x + 14, top + bh - 22, { lineBreak: false });
      const length = duration(video.cover && video.cover.duration_seconds);
      if (length) {
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF')
          .text(length, x, top + bh - 21.5, { width: bw - 14, align: 'right', lineBreak: false });
      }
      doc.restore();
      doc.link(x, top, bw, bh, video.url);
      let ly = top + bh + 7;
      doc.font('Helvetica').fontSize(8.5).fillColor(C.muted);
      doc.text(fit(`Abre no site, sem senha${video.validUntilLabel ? `, até ${video.validUntilLabel}` : ''}.`, W), M, ly, { lineBreak: false });
      ly += 12;
      doc.font('Helvetica').fontSize(8.5).fillColor(C.brand);
      linkLine(video.url, M, ly, W);
      doc.y = ly + 22;
    });
    if (externalLink) {
      ensure(58);
      const top = doc.y;
      doc.roundedRect(M, top, W, 50, 10).fill(C.bg);
      doc.circle(M + 25, top + 25, 13).fill(C.brand);
      doc.polygon([M + 21, top + 19], [M + 21, top + 31], [M + 31, top + 25]).fill('#FFFFFF');
      doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text('Vídeo enviado por link', M + 48, top + 11, { lineBreak: false });
      doc.font('Helvetica').fontSize(8.5).fillColor(C.brand);
      linkLine(externalLink, M + 48, top + 27, W - 60);
      doc.link(M, top, W, 50, externalLink);
      doc.y = top + 58;
    }
  }

  // ---------- Fotos ----------
  const photoGap = 10;
  const cellW = (W - photoGap) / 2;
  const photoRows = [];
  {
    const requestTime = new Date(request.created_at).getTime();
    const open = (file, index) => {
      let image = null;
      let ratio = 4 / 3;
      try {
        let src = file.file_data || null;
        if (!src && file.stored_name && uploadDir) {
          const diskPath = path.join(uploadDir, path.basename(String(file.stored_name)));
          if (fs.existsSync(diskPath)) src = fs.readFileSync(diskPath);
        }
        if (src) {
          image = doc.openImage(src);
          const turned = image.orientation > 4;
          ratio = (turned ? image.height : image.width) / (turned ? image.width : image.height);
        }
      } catch (e) {
        image = null;
      }
      const sentAt = new Date(file.created_at).getTime();
      const later = index >= 3 && Number.isFinite(sentAt) && Number.isFinite(requestTime) && sentAt - requestTime > 2 * 60 * 60 * 1000;
      const label = index < 3 ? PHOTO_LABELS[index] : (later && when(file.created_at) ? `Enviada depois, em ${when(file.created_at).short}` : 'Foto complementar');
      return { image, ratio, label, number: index + 1 };
    };
    for (let i = 0; i < photos.length; i += 2) {
      const row = photos.slice(i, i + 2).map((file, j) => open(file, i + j));
      const natural = Math.max(...row.map((p) => cellW / p.ratio));
      photoRows.push({ row, ch: Math.min(Math.max(natural, cellW * 0.62), cellW * 1.34) });
    }
  }
  heading('Fotos', photos.length ? `${photos.length} enviada${photos.length === 1 ? '' : 's'}` : 'nenhuma enviada', photoRows.length ? photoRows[0].ch + 28 : 40);
  if (!photos.length) {
    textBox('O pedido não tem fotos.', { fill: C.bg, bar: C.muted, color: C.muted });
  } else {
    const gap = photoGap;
    const cw = cellW;
    for (const { row, ch } of photoRows) {
      ensure(ch + 28);
      const top = doc.y;
      row.forEach((photo, j) => {
        const x = M + j * (cw + gap);
        doc.save();
        doc.roundedRect(x, top, cw, ch, 9).clip();
        doc.rect(x, top, cw, ch).fill(C.bg);
        if (photo.image) {
          doc.image(photo.image, x, top, { fit: [cw, ch], align: 'center', valign: 'center' });
        } else {
          doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text('Foto indisponível', x, top + ch / 2 - 5, { width: cw, align: 'center', lineBreak: false });
        }
        doc.restore();
        const capY = top + ch + 7;
        doc.circle(x + 7, capY + 4.5, 7).fill(C.brand);
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text(String(photo.number), x, capY + 1.6, { width: 14, align: 'center', lineBreak: false });
        doc.font('Helvetica').fontSize(8.5).fillColor(C.text);
        doc.text(fit(photo.label, cw - 19), x + 19, capY + 0.5, { lineBreak: false });
      });
      doc.y = top + ch + 28;
    }
  }

  // ---------- Equipamento e tentativas ----------
  const equipment = [
    ['Mesa de som', request.equipment_console],
    ['Caixas de som', request.equipment_speakers],
    ['Microfones', request.equipment_microphones]
  ].filter(([, value]) => clean(value));
  if (equipment.length) {
    heading('Equipamento atual');
    equipment.forEach(([label, value], index) => {
      const lines = wrap(value, W - 110, 'Helvetica-Bold', 10);
      const h = lines.length * 14 + 12;
      ensure(h);
      const top = doc.y;
      doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text(label, M, top + 7, { width: 100, lineBreak: false });
      lines.forEach((line, k) => {
        doc.font('Helvetica-Bold').fontSize(10).fillColor(C.ink).text(line, M + 110, top + 6 + k * 14, { lineBreak: false });
      });
      doc.y = top + h;
      if (index < equipment.length - 1) doc.moveTo(M, doc.y).lineTo(M + W, doc.y).lineWidth(0.6).strokeColor(C.line).stroke();
    });
    doc.y += 8;
  }
  if (clean(request.previous_attempts)) {
    heading('O que já foi tentado');
    textBox(request.previous_attempts, { fill: C.bg, bar: C.muted });
  }

  // ---------- Avaliação da equipe (só o que o pastor já vê no acompanhamento) ----------
  const team = [];
  if (request.status === 'NECESSITA_AJUSTES') {
    team.push({ title: 'O que a equipe precisa', text: request.adjustment_request || 'Responda na conversa do WhatsApp ou pelo acompanhamento do pedido.', fill: C.amber50, bar: C.amber, titleColor: C.amberInk });
  }
  if (request.status === 'RECUSADO' && clean(request.rejected_reason)) {
    team.push({ title: 'Motivo', text: request.rejected_reason, fill: C.red50, bar: C.red, titleColor: C.redInk });
  }
  if (clean(request.public_technical_note)) {
    team.push({ title: 'Mensagem da equipe', text: request.public_technical_note, fill: C.brand50, bar: C.brand, titleColor: C.brand });
  }
  if (request.planning_year) {
    const planned = request.planning_semester ? `o ${request.planning_semester}º semestre de ${request.planning_year}` : `${request.planning_year}, com o semestre ainda a definir`;
    team.push({ title: 'Previsão de atendimento', text: `Previsto para ${planned}. A data pode mudar se surgirem urgências.`, fill: C.bg, bar: C.brand, titleColor: C.brand });
  }
  if (clean(request.combens_code)) {
    team.push({ title: 'Código no COMBENS', text: request.combens_code, fill: C.bg, bar: C.green, titleColor: C.green });
  }
  if (team.length) {
    heading('Avaliação da equipe');
    team.forEach((item) => textBox(item.text, item));
  }

  // ---------- Para conversarmos ----------
  heading('Para conversarmos');
  textBox('Responda na conversa do WhatsApp em que este relatório chegou. Se algo mudou desde o envio, como o defeito piorar ou voltar a funcionar, conte para a equipe.', { fill: C.bg, bar: C.brand });
  if (trackUrl) {
    ensure(30);
    const top = doc.y;
    doc.font('Helvetica').fontSize(8.5).fillColor(C.muted);
    doc.text(fit(`Acompanhe o pedido a qualquer hora, sem senha, com o código ${code}:`, W), M, top, { lineBreak: false });
    doc.fillColor(C.brand);
    linkLine(trackUrl, M, top + 12, W);
    doc.y = top + 30;
  }

  // ---------- Rodapé com número de páginas ----------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const fy = PH - 28;
    doc.moveTo(M, fy - 8).lineTo(M + W, fy - 8).lineWidth(0.6).strokeColor(C.line).stroke();
    doc.font('Helvetica').fontSize(7).fillColor(C.muted)
      .text('Igreja Cristã Maranata · Triagem de Sonorização · Pernambuco', M, fy, { lineBreak: false });
    doc.text(`${code}  ·  página ${i - range.start + 1} de ${range.count}`, M, fy, { width: W, align: 'right', lineBreak: false });
  }
}

module.exports = { drawPastorReportPdf, pastorReportFilename, clean };
