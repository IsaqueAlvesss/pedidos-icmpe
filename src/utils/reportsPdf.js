// PDF de relatórios com a identidade do painel (azul #2147C6 + âmbar).
const { statusLabel, FILTER_ALIASES, severityInfo } = require('./status');
const { groupName, NEED_LABELS } = require('./reportStats');

const C = {
  brand: '#2147C6', brand50: '#EEF2FE', amber: '#E09A12', ink: '#0E1630', text: '#2A3350',
  muted: '#667090', line: '#E4E8F1', bg: '#F3F5F9', green: '#0F9D6B', red: '#D93A3A', violet: '#6D3FD8', teal: '#0E8BAF'
};

// Junta os status antigos nas etapas atuais
function stageCounts(statusCounts) {
  const sum = (list) => list.reduce((t, s) => t + (statusCounts[s] || 0), 0);
  return [
    { key: 'ABERTA', label: 'Recebidas', color: C.brand, n: sum(FILTER_ALIASES.ABERTA) },
    { key: 'EM_ANALISE', label: 'Em análise', color: C.teal, n: sum(FILTER_ALIASES.EM_ANALISE) },
    { key: 'NECESSITA_AJUSTES', label: 'Aguardando pastor', color: C.amber, n: sum(['NECESSITA_AJUSTES']) },
    { key: 'APROVADA_PARA_COMBENS', label: 'Aprovadas (abrir no COMBENS)', color: C.green, n: sum(FILTER_ALIASES.APROVADA_PARA_COMBENS) },
    { key: 'OS_COMBENS_GERADA', label: 'COMBENS aberto', color: C.violet, n: sum(['OS_COMBENS_GERADA']) },
    { key: 'CONCLUIDA', label: 'Concluídas', color: C.muted, n: sum(['CONCLUIDA']) },
    { key: 'RECUSADO', label: 'Indeferidas', color: C.red, n: sum(['RECUSADO']) }
  ];
}

function drawReportsPdf(doc, data) {
  const { statusCounts, bySeverity, byCity, byChurch, slaRows, recent, approvalRows, filters, formatDateTime, monthTitle, maintenance, byDistrict = [], byArea = [], monthly = null } = data;
  const M = 42;
  const W = doc.page.width - M * 2;
  const bottom = () => doc.page.height - M - 20;
  const ensure = (h) => { if (doc.y + h > bottom()) { doc.addPage(); doc.y = M; } };
  const val = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));

  const stages = stageCounts(statusCounts);
  const total = stages.reduce((t, s) => t + s.n, 0);
  const n = (key) => (stages.find((s) => s.key === key) || {}).n || 0;
  const decided = n('APROVADA_PARA_COMBENS') + n('OS_COMBENS_GERADA') + n('CONCLUIDA') + n('RECUSADO');
  const approved = decided - n('RECUSADO');
  const rate = decided ? Math.round((approved / decided) * 100) : 0;

  // ---------- Cabeçalho ----------
  doc.rect(0, 0, doc.page.width, 124).fill(C.brand);
  [6, 13, 2, 9].forEach((h, i) => doc.roundedRect(M + i * 6.5, 40 - h, 3.6, h * 2, 1.8).fill(i === 2 ? C.amber : '#FFFFFF'));
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF').text('Triagem de Sonorização', M + 34, 30);
  doc.font('Helvetica').fontSize(9).fillColor('#C9D4FA').text('Igreja Cristã Maranata · Pernambuco', M + 34, 43);
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#FFFFFF').text(monthTitle ? 'Relatório mensal · ' + monthTitle : 'Relatório de pedidos', M, 68);
  const period = `${filters.start_date ? String(filters.start_date).split('-').reverse().join('/') : 'desde o início'} até ${filters.end_date ? String(filters.end_date).split('-').reverse().join('/') : 'hoje'}`;
  const extra = [
    filters.status ? `Etapa: ${statusLabel(filters.status)}` : '',
    filters.city ? `Cidade: ${filters.city}` : '',
    filters.issue_severity ? `Gravidade: ${severityInfo(filters.issue_severity).label}` : '',
    filters.district ? `Polo: ${groupName(filters.district)}` : '',
    filters.area ? `Área: ${groupName(filters.area)}` : '',
    filters.sound_need_type ? `Tipo: ${NEED_LABELS[filters.sound_need_type] || filters.sound_need_type}` : ''
  ].filter(Boolean).join('  ·  ');
  doc.font('Helvetica').fontSize(10).fillColor('#DCE4FD').text(`Período: ${period}${extra ? '  ·  ' + extra : ''}`, M, 96, { width: W });
  doc.y = 146;

  // ---------- Números principais ----------
  const kpis = [
    ['Pedidos no período', total, C.brand],
    ['Em triagem agora', n('ABERTA') + n('EM_ANALISE') + n('NECESSITA_AJUSTES'), C.amber],
    ['Aprovados', approved, C.green],
    ['Taxa de aprovação', `${rate}%`, C.violet]
  ];
  const gap = 10;
  const kw = (W - gap * 3) / 4;
  const ky = doc.y;
  kpis.forEach(([label, value, color], i) => {
    const x = M + i * (kw + gap);
    const y = ky;
    doc.roundedRect(x, y, kw, 70, 10).fill(C.bg);
    doc.rect(x, y + 14, 3, 42).fill(color);
    doc.font('Helvetica').fontSize(8.5).fillColor(C.muted).text(label, x + 14, y + 13, { width: kw - 22 });
    doc.font('Helvetica-Bold').fontSize(24).fillColor(C.ink).text(String(value), x + 14, y + 30, { width: kw - 22 });
  });
  doc.y = ky + 88;

  const section = (title, subtitle) => {
    ensure(70);
    const y = doc.y;
    doc.rect(M, y + 2, 3, 13).fill(C.amber);
    doc.font('Helvetica-Bold').fontSize(13).fillColor(C.ink).text(title, M + 10, y);
    if (subtitle) doc.font('Helvetica').fontSize(9).fillColor(C.muted).text(subtitle, M + 10, doc.y + 1);
    doc.y += 10;
  };

  // barras horizontais
  const bars = (rows) => {
    const max = Math.max(1, ...rows.map((r) => r.n));
    const labelW = 170;
    const barW = W - labelW - 50;
    rows.forEach((r) => {
      ensure(22);
      const y = doc.y;
      doc.font('Helvetica').fontSize(9.5).fillColor(C.text).text(r.label, M, y + 3, { width: labelW - 10, lineBreak: false, ellipsis: true });
      doc.roundedRect(M + labelW, y + 2, barW, 12, 6).fill(C.bg);
      if (r.n) doc.roundedRect(M + labelW, y + 2, Math.max(12, (r.n / max) * barW), 12, 6).fill(r.color || C.brand);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(C.ink).text(String(r.n), M + labelW + barW + 10, y + 3, { width: 40 });
      doc.y = y + 21;
    });
    doc.y += 8;
  };

  // tabela simples
  const table = (headers, rows, widths) => {
    const tw = widths.reduce((a, b) => a + b, 0);
    const scale = W / tw;
    const ws = widths.map((w) => w * scale);
    ensure(40);
    let y = doc.y;
    doc.roundedRect(M, y, W, 22, 6).fill(C.brand50);
    let x = M;
    headers.forEach((h, i) => { doc.font('Helvetica-Bold').fontSize(8).fillColor(C.brand).text(h, x + 8, y + 7, { width: ws[i] - 12, lineBreak: false }); x += ws[i]; });
    doc.y = y + 26;
    if (!rows.length) {
      doc.font('Helvetica').fontSize(9).fillColor(C.muted).text('Nada no período selecionado.', M + 8, doc.y);
      doc.y += 16;
      return;
    }
    rows.forEach((row, ri) => {
      ensure(22);
      y = doc.y;
      if (ri % 2 === 1) doc.rect(M, y - 4, W, 20).fill(C.bg);
      x = M;
      row.forEach((cell, i) => {
        doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(i === 0 ? C.ink : C.text)
          .text(val(cell), x + 8, y, { width: ws[i] - 12, lineBreak: false, ellipsis: true });
        x += ws[i];
      });
      doc.y = y + 20;
    });
    doc.y += 12;
  };

  section('Pedidos por etapa', 'Onde cada pedido do período está agora.');
  bars(stages.map((s) => ({ label: s.label, n: s.n, color: s.color })));

  // colunas por mês: chegaram (azul) x decididos (cinza)
  if (monthly && monthly.months.length && (monthly.totalIn || monthly.totalDecided)) {
    section('Pedidos por mês', `Chegaram ${monthly.totalIn} · decididos pela equipe ${monthly.totalDecided}`);
    const chartH = 120;
    ensure(chartH + 50);
    const top = doc.y + 12;
    const base = top + chartH;
    const colW = W / monthly.months.length;
    const barW = Math.min(12, colW * 0.3);
    doc.moveTo(M, base).lineTo(M + W, base).lineWidth(0.8).strokeColor(C.line).stroke();
    monthly.months.forEach((m, i) => {
      const cx = M + colW * i + colW / 2;
      [[m.received, C.brand, -barW - 1], [m.decided, '#B9C1D6', 1]].forEach(([v, color, dx]) => {
        if (!v) return;
        const h = Math.max(3, (v / monthly.max) * (chartH - 14));
        doc.rect(cx + dx, base - h, barW, h).fill(color);
        doc.font('Helvetica-Bold').fontSize(6.5).fillColor(C.text).text(String(v), cx + dx - 6, base - h - 9, { width: barW + 12, align: 'center', lineBreak: false });
      });
      doc.font('Helvetica').fontSize(7).fillColor(C.muted)
        .text(m.label + (m.showYear ? '/' + String(m.year).slice(2) : ''), cx - colW / 2, base + 5, { width: colW, align: 'center', lineBreak: false });
    });
    const ly = base + 22;
    doc.rect(M, ly, 8, 8).fill(C.brand);
    doc.font('Helvetica').fontSize(8).fillColor(C.text).text('Chegaram', M + 12, ly, { lineBreak: false });
    doc.rect(M + 70, ly, 8, 8).fill('#B9C1D6');
    doc.fillColor(C.text).text('Decididos (1ª resposta da equipe)', M + 82, ly, { lineBreak: false });
    doc.y = ly + 26;
  }

  section('Gravidade informada pelo pastor');
  const sevColor = { critical: C.red, high: C.amber, medium: C.brand, low: C.muted };
  bars(bySeverity.map((r) => { const s = severityInfo(r.issue_severity); return { label: s.label || 'Não informada', n: Number(r.total) || 0, color: sevColor[s.tone] || C.muted }; }));

  section('Cidades com mais pedidos');
  bars(byCity.map((r) => ({ label: val(r.city), n: Number(r.total) || 0, color: C.brand })));

  const groupTable = (title, label, rows) => {
    if (!rows.length) return;
    section(title, 'Aprovação considera só os pedidos já decididos. 1ª resposta: tempo médio até a primeira decisão da equipe.');
    table([label, 'Pedidos', 'Aprovados', 'Indeferidos', 'Aguardando', 'Aprovação', '1ª resposta'],
      rows.map((g) => [g.name, g.total, g.approved, g.rejected, g.pending, g.rate === null ? '—' : g.rate + '%', g.avgLabel]),
      [160, 52, 62, 64, 70, 60, 70]);
  };
  groupTable('Pedidos por polo', 'Polo', byDistrict);
  groupTable('Pedidos por área', 'Área', byArea);

  section('Igrejas com mais pedidos');
  table(['Igreja', 'Código', 'Cidade', 'Pedidos'], byChurch.map((r) => [r.church_name, r.church_code, r.city, r.total]), [230, 70, 130, 60]);

  section('Pedidos parados', 'Abertos e sem andamento, do mais antigo para o mais novo.');
  table(['OS', 'Igreja', 'Etapa', 'Parado há'], slaRows.map((r) => [r.public_code || r.protocol, r.church_name, statusLabel(r.status), `${r.days_stopped} dia(s)`]), [80, 200, 130, 80]);

  section('Pedidos recentes');
  table(['OS', 'Igreja', 'Cidade', 'Gravidade', 'Etapa', 'Recebido'],
    recent.map((r) => [r.public_code || r.protocol, r.church_name || r.requester_name, r.city, severityInfo(r.issue_severity).label, statusLabel(r.status), formatDateTime(r.created_at).slice(0, 10)]),
    [70, 150, 85, 60, 110, 65]);

  section('Aprovados e COMBENS');
  table(['OS', 'Igreja', 'Código COMBENS', 'Etapa', 'Aprovado por'],
    approvalRows.map((r) => [r.public_code || r.protocol, r.church_name, r.catalog_code, statusLabel(r.status), `${val(r.approved_by_name)} · ${r.approved_at ? formatDateTime(r.approved_at).slice(0, 10) : '-'}`]),
    [70, 150, 95, 110, 120]);

  if (maintenance && maintenance.length) {
    const totalCost = maintenance.reduce((t, m) => t + (Number(m.cost) || 0), 0);
    section('Manutenções registradas', maintenance.length + ' registro(s)' + (totalCost ? ' · total R$ ' + totalCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''));
    table(['Data', 'Igreja', 'Tipo', 'Equipamento', 'Valor'],
      maintenance.map((m) => [formatDateTime(m.done_at).slice(0, 10), m.church_name || m.church_code, m.kind, m.equipment, m.cost ? 'R$ ' + Number(m.cost).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '-']),
      [65, 165, 80, 130, 70]);
  }

  // rodapé com páginas
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    const keep = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor(C.muted)
      .text(`Triagem de Sonorização · ICM Pernambuco · Gerado em ${formatDateTime(new Date())}`, M, doc.page.height - 30, { width: W / 1.4, lineBreak: false })
      .text(`Página ${i + 1} de ${range.count}`, M, doc.page.height - 30, { width: W, align: 'right', lineBreak: false });
    doc.page.margins.bottom = keep;
  }
}

module.exports = { drawReportsPdf };
