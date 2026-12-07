// Números extras dos relatórios: pedidos por polo/área e evolução mês a mês.
// Recebem o WHERE já montado por buildReportFilters (colunas sem prefixo).

const APPROVED = "('APROVADO','PRONTA_PARA_COMBENS','APROVADA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','OS_COMBENS_GERADA','CONCLUIDA')";
const PENDING = "('ABERTA','PENDENTE','EM_ANALISE','ORCAMENTANDO','NECESSITA_AJUSTES')";

// 1ª decisão da equipe sobre cada pedido (aprovar, pedir ajuste ou indeferir).
const FIRST_DECISION = `(
  SELECT request_id, MIN(created_at) AS first_at FROM audit_logs
  WHERE action IN ('APPROVE_OS_FOR_COMBENS', 'REQUEST_OS_ADJUSTMENTS', 'REJECT_OS')
  GROUP BY request_id
)`;

const NEED_LABELS = {
  Manutencao: 'Manutenção', Aquisicao: 'Aquisição', Instalacao: 'Instalação',
  Substituicao: 'Substituição', Adequacao: 'Adequação', Diagnostico: 'Diagnóstico', Outros: 'Outros'
};

function prefixWhere(where) {
  return String(where || '').replace(/\b(created_at|status|city|category|issue_severity|os_kind|district|area|sound_need_type)\b/g, 'r.$1');
}

// "BOA VIAGEM - PE" -> "Boa Viagem"
function groupName(value) {
  if (!value || !String(value).trim()) return 'Não informado';
  return String(value).trim().replace(/\s*-\s*PE$/i, '').toLowerCase()
    .replace(/(^|[\s(/-])(\S)/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (w) => w.toLowerCase())
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix)\b/g, (w) => w.toUpperCase());
}

function formatHours(hours) {
  if (hours === null || hours === undefined || hours === '') return '—';
  const h = Number(hours);
  if (!Number.isFinite(h)) return '—';
  if (h < 24) return `${Math.max(1, Math.round(h))} h`;
  const d = h / 24;
  return `${d < 10 ? d.toFixed(1).replace('.', ',') : Math.round(d)} dias`;
}

async function loadGroupStats(pool, where, params, groupBy) {
  const col = groupBy === 'area' ? 'area' : 'district';
  const [rows] = await pool.query(
    `SELECT NULLIF(TRIM(r.${col}), '') AS grp,
            COUNT(*) AS total,
            SUM(r.status IN ${APPROVED}) AS approved,
            SUM(r.status = 'RECUSADO') AS rejected,
            SUM(r.status IN ${PENDING}) AS pending,
            COUNT(fr.first_at) AS answered,
            AVG(TIMESTAMPDIFF(HOUR, r.created_at, fr.first_at)) AS avg_hours
     FROM requests r
     LEFT JOIN ${FIRST_DECISION} fr ON fr.request_id = r.id
     ${prefixWhere(where)}
     GROUP BY grp
     ORDER BY total DESC, grp`,
    params
  );
  return rows.map((g) => {
    const approved = Number(g.approved) || 0;
    const rejected = Number(g.rejected) || 0;
    const decided = approved + rejected;
    return {
      raw: g.grp,
      name: groupName(g.grp),
      total: Number(g.total) || 0,
      approved,
      rejected,
      pending: Number(g.pending) || 0,
      answered: Number(g.answered) || 0,
      rate: decided ? Math.round((approved / decided) * 100) : null,
      avgHours: g.avg_hours === null ? null : Number(g.avg_hours),
      avgLabel: formatHours(g.avg_hours)
    };
  });
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// Meses do gráfico: o período filtrado (até 24 meses) ou os últimos 12.
function monthRange(filters, now = new Date()) {
  const parse = (v) => (/^\d{4}-\d{2}/.test(String(v || '')) ? { y: Number(v.slice(0, 4)), m: Number(v.slice(5, 7)) - 1 } : null);
  const end = parse(filters.end_date) || { y: now.getFullYear(), m: now.getMonth() };
  let start = parse(filters.start_date);
  if (!start) start = { y: end.y, m: end.m - 11 };
  const list = [];
  let y = start.y, m = start.m;
  while (y * 12 + m <= end.y * 12 + end.m) {
    const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    list.push({ key: `${yy}-${String(mm + 1).padStart(2, '0')}`, label: MONTHS[mm], year: yy });
    m += 1;
    if (list.length > 400) break;
  }
  return list.slice(-24);
}

async function loadMonthly(pool, where, params, filters) {
  const months = monthRange(filters);
  if (!months.length) return { months: [], max: 0, totalIn: 0, totalDecided: 0 };
  const from = `${months[0].key}-01 00:00:00`;
  const pw = prefixWhere(where);
  const and = pw ? `${pw} AND` : 'WHERE';
  const [inRows] = await pool.query(
    `SELECT DATE_FORMAT(r.created_at, '%Y-%m') AS ym, COUNT(*) AS n
     FROM requests r ${and} r.created_at >= ? GROUP BY ym`, [...params, from]);
  const [decRows] = await pool.query(
    `SELECT DATE_FORMAT(fr.first_at, '%Y-%m') AS ym, COUNT(*) AS n
     FROM requests r JOIN ${FIRST_DECISION} fr ON fr.request_id = r.id
     ${and} fr.first_at >= ? GROUP BY ym`, [...params, from]);
  const inMap = Object.fromEntries(inRows.map((r) => [r.ym, Number(r.n) || 0]));
  const decMap = Object.fromEntries(decRows.map((r) => [r.ym, Number(r.n) || 0]));
  const list = months.map((mo, i) => ({
    ...mo,
    showYear: i === 0 || mo.label === 'jan',
    received: inMap[mo.key] || 0,
    decided: decMap[mo.key] || 0
  }));
  return {
    months: list,
    max: Math.max(1, ...list.map((m) => Math.max(m.received, m.decided))),
    totalIn: list.reduce((t, m) => t + m.received, 0),
    totalDecided: list.reduce((t, m) => t + m.decided, 0)
  };
}

// Opções dos filtros: só polos/áreas/tipos que aparecem em algum pedido.
async function loadFilterOptions(pool, osKindWhere, osKindValues) {
  const pick = async (col) => {
    const [rows] = await pool.query(
      `SELECT DISTINCT ${col} AS v FROM requests WHERE ${osKindWhere} AND ${col} IS NOT NULL AND TRIM(${col}) <> '' ORDER BY v`,
      osKindValues);
    return rows.map((r) => ({ value: r.v, label: col === 'sound_need_type' ? (NEED_LABELS[r.v] || r.v) : groupName(r.v) }));
  };
  return { districts: await pick('district'), areas: await pick('area'), needs: await pick('sound_need_type') };
}

module.exports = { loadGroupStats, loadMonthly, loadFilterOptions, prefixWhere, groupName, formatHours, NEED_LABELS, monthRange };
