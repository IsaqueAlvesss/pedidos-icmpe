// Relacao oficial atualizada a partir do CSV enviado pela equipe em 04/12/2026.
const { churches } = require('./igrejasPE.json');
const CIDADES = require('./igrejasPECidades.json');
const SMALL = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
const KEEP = new Set(['JK', 'PE', 'I', 'II', 'III', 'IV', 'V']);
function titleCase(text) {
  return String(text).split(/(\s+|\/|-)/).map((part, i) => {
    if (!/[A-Za-z\u00C0-\u00FF]/.test(part)) return part;
    if (KEEP.has(part)) return part;
    const lower = part.toLocaleLowerCase('pt-BR');
    if (i > 0 && SMALL.has(lower)) return lower;
    return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
  }).join('');
}
const IGREJAS_PE = new Map(churches.map((church) => [church.church_code, {
  church_code: church.church_code,
  church_name: `ICM ${titleCase(church.church_name)}`,
  pastor_name: titleCase(church.pastor_name),
  district: titleCase(church.district),
  area: titleCase(church.area),
  city: CIDADES[church.church_code] || '',
  pastor_incompleto: false
}]));
const POLOS_PE = [...new Set([...IGREJAS_PE.values()].map(c => c.district))].sort((a,b) => a.localeCompare(b, 'pt-BR'));
function findIgreja(code) {
  return IGREJAS_PE.get(String(code || '').replace(/\D/g, '')) || null;
}
// O que foi editado no painel (tabela churches) vale mais que a relação oficial;
// a relação só completa os campos que estiverem vazios no cadastro.
function resolveChurch(code, saved = null) {
  const official = findIgreja(code);
  if (!official && !saved) return null;
  const pick = (field) => {
    const own = saved && saved[field] !== undefined && saved[field] !== null ? String(saved[field]).trim() : '';
    return own || (official && official[field]) || '';
  };
  return {
    ...(official || {}), ...(saved || {}),
    church_code: (saved && saved.church_code) || (official && official.church_code) || String(code),
    church_name: pick('church_name'),
    pastor_name: pick('pastor_name'),
    city: pick('city'),
    district: pick('district'),
    area: pick('area'),
    pastor_incompleto: false
  };
}
module.exports = { IGREJAS_PE, POLOS_PE, findIgreja, resolveChurch, titleCase };