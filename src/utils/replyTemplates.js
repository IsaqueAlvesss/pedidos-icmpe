// Respostas prontas usadas no detalhe do pedido.
// A equipe edita em /admin/respostas; enquanto não houver nada salvo, valem os textos abaixo.
const pool = require('../db');
const { hasTable } = require('./schemaFeatures');

const KINDS = {
  adjust: { label: 'Pedir mais informações', hint: 'O pastor vai ler: diga exatamente o que ele precisa enviar.' },
  opinion: { label: 'Parecer técnico', hint: 'Uso interno da equipe: resumo do diagnóstico.' },
  reject: { label: 'Indeferir', hint: 'O pastor vai ler: explique o motivo com cuidado.' }
};

const DEFAULTS = {
  adjust: [
    ['Vídeo do problema', 'Envie um vídeo curto (até 1 minuto) mostrando o problema acontecendo, com o som ligado.'],
    ['Foto da mesa', 'Envie uma foto de perto da mesa de som, mostrando o modelo e as conexões atrás.'],
    ['Fotos das caixas', 'Envie fotos das caixas de som e dos retornos, mostrando onde estão e os cabos ligados.'],
    ['Cabos', 'Envie fotos de perto dos cabos e conectores onde o problema aparece.'],
    ['Modelo', 'Informe a marca e o modelo do equipamento com defeito (fica numa etiqueta atrás ou embaixo).']
  ],
  opinion: [
    ['Caixa com defeito', 'Caixa de som com defeito confirmado no vídeo (corte/chiado). Solicitar manutenção ou troca.'],
    ['Mesa com defeito', 'Mesa de som com falha em canais confirmada nas evidências. Solicitar manutenção.'],
    ['Microfones', 'Microfones sem fio com falha/interferência. Solicitar manutenção ou reposição.'],
    ['Cabeamento', 'Cabos e conectores danificados. Solicitar substituição do cabeamento.'],
    ['Equipamento insuficiente', 'O sistema atual não atende ao tamanho do templo. Solicitar aquisição de equipamento.'],
    ['Instalação nova', 'Templo sem sonorização instalada. Solicitar projeto e instalação.']
  ],
  reject: [
    ['Não é sonorização', 'O pedido não trata de sonorização. Procure o setor responsável.'],
    ['Resolve localmente', 'O problema pode ser resolvido localmente com ajuste simples, sem abertura no COMBENS. A equipe orientará o pastor.'],
    ['Repetido', 'Já existe outro pedido para o mesmo problema desta igreja.'],
    ['Sem resposta', 'Não recebemos as informações solicitadas a tempo. Abra um novo pedido quando puder enviá-las.']
  ]
};

// Grava os textos padrão na primeira vez, para a equipe poder editá-los
async function seedIfEmpty() {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM reply_templates');
  if (Number(n)) return;
  const rows = [];
  Object.entries(DEFAULTS).forEach(([kind, list]) => list.forEach(([label, body], i) => rows.push([kind, label, body, (i + 1) * 10])));
  await pool.query('INSERT INTO reply_templates (kind, label, body, sort_order) VALUES ?', [rows]);
}

// Devolve { adjust: [[label, body], ...], opinion: [...], reject: [...] }
async function loadTemplates() {
  const out = { adjust: DEFAULTS.adjust, opinion: DEFAULTS.opinion, reject: DEFAULTS.reject };
  try {
    if (!(await hasTable('reply_templates'))) return out;
    const [rows] = await pool.query('SELECT kind, label, body FROM reply_templates ORDER BY kind, sort_order, id');
    if (!rows.length) return out;
    Object.keys(KINDS).forEach((k) => { out[k] = rows.filter((r) => r.kind === k).map((r) => [r.label, r.body]); });
  } catch (err) {
    console.error(err);
  }
  return out;
}

module.exports = { KINDS, DEFAULTS, seedIfEmpty, loadTemplates };
