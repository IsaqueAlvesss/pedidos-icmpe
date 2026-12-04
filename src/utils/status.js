// Fluxo da triagem de sonorização.
// Etapas ativas: Recebida → Em análise → (Aguardando pastor) → Aprovada → COMBENS aberto → Concluída | Indeferida.
// Status antigos (ORCAMENTANDO, PRONTA_PARA_COMBENS, ENVIADA_AO_PRESBITERIO) continuam
// reconhecidos para os registros que já existem no banco, mas não são mais usados.

const STATUS = {
  ABERTA: { label: 'Recebida', tone: 'new', pastor: 'Pedido recebido. Aguardando a equipe técnica.' },
  EM_ANALISE: { label: 'Em análise', tone: 'progress', pastor: 'A equipe técnica está avaliando as fotos e o vídeo.' },
  NECESSITA_AJUSTES: { label: 'Aguardando pastor', tone: 'waiting', pastor: 'A equipe precisa de mais informações. Responda abaixo.' },
  APROVADA_PARA_COMBENS: { label: 'Aprovada', tone: 'approved', pastor: 'Aprovado na triagem. A equipe vai abrir o pedido no COMBENS.' },
  OS_COMBENS_GERADA: { label: 'COMBENS aberto', tone: 'combens', pastor: 'Pedido aberto no COMBENS.' },
  CONCLUIDA: { label: 'Concluída', tone: 'done', pastor: 'Atendimento concluído.' },
  RECUSADO: { label: 'Indeferida', tone: 'rejected', pastor: 'O pedido não foi aprovado. Veja o motivo abaixo.' },
  // legados
  PENDENTE: { label: 'Recebida', tone: 'new', pastor: 'Pedido recebido.' },
  ORCAMENTANDO: { label: 'Em análise', tone: 'progress', pastor: 'A equipe técnica está avaliando o pedido.' },
  PRONTA_PARA_COMBENS: { label: 'Aprovada', tone: 'approved', pastor: 'Aprovado na triagem.' },
  ENVIADA_AO_PRESBITERIO: { label: 'Aprovada', tone: 'approved', pastor: 'Aprovado na triagem.' },
  APROVADO: { label: 'Aprovada', tone: 'approved', pastor: 'Aprovado na triagem.' }
};

// Ordem exibida na linha do tempo e nos filtros
const FLOW = ['ABERTA', 'EM_ANALISE', 'NECESSITA_AJUSTES', 'APROVADA_PARA_COMBENS', 'OS_COMBENS_GERADA', 'CONCLUIDA'];
const FILTER_STATUSES = [...FLOW, 'RECUSADO'];

// Agrupamentos (incluem os legados) para consultas
const OPEN_STATUSES = ['ABERTA', 'PENDENTE', 'EM_ANALISE', 'ORCAMENTANDO', 'NECESSITA_AJUSTES', 'APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO', 'OS_COMBENS_GERADA'];
const TRIAGE_STATUSES = ['ABERTA', 'PENDENTE', 'EM_ANALISE', 'ORCAMENTANDO'];
const APPROVED_STATUSES = ['APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO', 'OS_COMBENS_GERADA', 'CONCLUIDA'];

// Equivalência para quando o filtro pede um status do fluxo atual
const FILTER_ALIASES = {
  ABERTA: ['ABERTA', 'PENDENTE'],
  EM_ANALISE: ['EM_ANALISE', 'ORCAMENTANDO'],
  APROVADA_PARA_COMBENS: ['APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO']
};

function statusInfo(status) {
  return STATUS[status] || { label: status || '-', tone: 'new', pastor: '' };
}

function statusLabel(status) {
  return statusInfo(status).label;
}

// Posição na linha do tempo (legados caem na etapa equivalente)
function flowIndex(status) {
  const canonical = {
    PENDENTE: 'ABERTA',
    ORCAMENTANDO: 'EM_ANALISE',
    PRONTA_PARA_COMBENS: 'APROVADA_PARA_COMBENS',
    ENVIADA_AO_PRESBITERIO: 'APROVADA_PARA_COMBENS',
    APROVADO: 'APROVADA_PARA_COMBENS'
  }[status] || status;
  return FLOW.indexOf(canonical);
}

const SEVERITY = {
  Critica: { label: 'Crítica', tone: 'critical' },
  Alta: { label: 'Alta', tone: 'high' },
  Media: { label: 'Média', tone: 'medium' },
  Baixa: { label: 'Baixa', tone: 'low' }
};

function severityInfo(value) {
  return SEVERITY[value] || { label: value || '-', tone: 'low' };
}

// Selos em HTML (rótulos fixos, sem dados do usuário) para usar nas views com <%- %>
function statusPill(status) {
  const info = statusInfo(status);
  return `<span class="ui-status t-${info.tone}">${info.label}</span>`;
}

function sevTag(value) {
  if (!value) return '<span class="ui-sev s-low">-</span>';
  const info = severityInfo(value);
  return `<span class="ui-sev s-${info.tone}"><i><b></b><b></b><b></b><b></b></i>${info.label}</span>`;
}

function eviTags(photoCount, hasVideo) {
  const photos = Number(photoCount) || 0;
  const cam = '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const play = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
  return `<span class="ui-evi"><span class="${photos ? 'is-on' : ''}">${cam}${photos}</span><span class="${hasVideo ? 'is-on' : ''}">${play}${hasVideo ? 'vídeo' : 'sem vídeo'}</span></span>`;
}

function daysLabel(days) {
  const d = Number(days) || 0;
  if (d <= 0) return 'hoje';
  if (d === 1) return 'há 1 dia';
  return `há ${d} dias`;
}

module.exports = {
  statusPill,
  sevTag,
  eviTags,
  daysLabel,
  STATUS,
  FLOW,
  FILTER_STATUSES,
  OPEN_STATUSES,
  TRIAGE_STATUSES,
  APPROVED_STATUSES,
  FILTER_ALIASES,
  statusInfo,
  statusLabel,
  flowIndex,
  severityInfo
};
