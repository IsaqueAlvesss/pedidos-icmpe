// Posição aproximada (lat, lon) de municípios de Pernambuco, para o mapa de bolhas dos relatórios.
// Precisão de ~10 km: serve para ver onde estão os pedidos, não para navegação.
const { normalizeMunicipio } = require('./peMunicipios');

const COORDS = {
  'Recife': [-8.05, -34.90], 'Olinda': [-8.01, -34.86], 'Jaboatão dos Guararapes': [-8.11, -35.01],
  'Paulista': [-7.94, -34.87], 'Cabo de Santo Agostinho': [-8.29, -35.03], 'Camaragibe': [-8.02, -34.98],
  'São Lourenço da Mata': [-8.00, -35.02], 'Moreno': [-8.12, -35.09], 'Igarassu': [-7.83, -34.91],
  'Abreu e Lima': [-7.91, -34.90], 'Ipojuca': [-8.40, -35.06], 'Ilha de Itamaracá': [-7.75, -34.83],
  'Itapissuma': [-7.78, -34.89], 'Goiana': [-7.56, -35.00], 'Vitória de Santo Antão': [-8.12, -35.29],
  'Caruaru': [-8.28, -35.97], 'Gravatá': [-8.20, -35.56], 'Bezerros': [-8.23, -35.75],
  'Santa Cruz do Capibaribe': [-7.95, -36.20], 'Toritama': [-8.01, -36.06], 'Surubim': [-7.83, -35.75],
  'Limoeiro': [-7.87, -35.45], 'Carpina': [-7.85, -35.25], 'Nazaré da Mata': [-7.74, -35.23],
  'Aliança': [-7.60, -35.23], 'Timbaúba': [-7.51, -35.31], 'Palmares': [-8.68, -35.59],
  'Barreiros': [-8.82, -35.19], 'Sirinhaém': [-8.59, -35.12], 'Escada': [-8.36, -35.22],
  'Bonito': [-8.47, -35.73], 'Belém de Maria': [-8.62, -35.83], 'Joaquim Nabuco': [-8.62, -35.53],
  'Catende': [-8.67, -35.72], 'Panelas': [-8.66, -36.01], 'Cupira': [-8.62, -35.95],
  'Garanhuns': [-8.89, -36.49], 'Jupi': [-8.71, -36.41], 'Correntes': [-9.13, -36.33],
  'Belo Jardim': [-8.34, -36.42], 'Pesqueira': [-8.36, -36.70], 'Arcoverde': [-8.42, -37.05],
  'Custódia': [-8.09, -37.64], 'Serra Talhada': [-7.99, -38.30], 'Afogados da Ingazeira': [-7.75, -37.63],
  'Salgueiro': [-8.07, -39.12], 'Petrolina': [-9.39, -40.50], 'Araripina': [-7.58, -40.50],
  'Ouricuri': [-7.88, -40.08], 'Floresta': [-8.60, -38.57], 'Petrolândia': [-8.98, -38.22],
  'Buíque': [-8.62, -37.16], 'Lajedo': [-8.66, -36.32], 'São Bento do Una': [-8.52, -36.44],
  'Águas Belas': [-9.11, -37.12], 'Ibimirim': [-8.54, -37.69], 'Sertânia': [-8.07, -37.27],
  'São José do Egito': [-7.48, -37.27], 'Tabira': [-7.59, -37.54], 'Exu': [-7.51, -39.72],
  'Bodocó': [-7.78, -39.94], 'Cabrobó': [-8.51, -39.31], 'Santa Maria da Boa Vista': [-8.80, -39.82],
  'Lagoa Grande': [-8.99, -40.27], 'Paudalho': [-7.90, -35.18], 'Bom Jardim': [-7.80, -35.59],
  'João Alfredo': [-7.86, -35.59], 'Passira': [-7.99, -35.58], 'Glória do Goitá': [-8.00, -35.29],
  'Ribeirão': [-8.51, -35.37], 'Rio Formoso': [-8.66, -35.16], 'Tamandaré': [-8.76, -35.10],
  'São José da Coroa Grande': [-8.89, -35.15], 'Água Preta': [-8.71, -35.53], 'Gameleira': [-8.58, -35.39],
  'Agrestina': [-8.46, -35.94], 'Altinho': [-8.49, -36.06], 'Cachoeirinha': [-8.49, -36.23],
  'Canhotinho': [-8.88, -36.20], 'Bom Conselho': [-9.17, -36.68]
};

// Limites usados no desenho (todo o estado, sem Fernando de Noronha)
const BOUNDS = { latMin: -9.55, latMax: -7.25, lonMin: -41.45, lonMax: -34.75 };

// Recebe [{ city, total }] e devolve pontos posicionados + cidades sem posição conhecida
function buildMapPoints(rows, width, height, pad = 24) {
  const merged = new Map();
  rows.forEach((row) => {
    const name = normalizeMunicipio(row.city);
    if (!name) return;
    merged.set(name, (merged.get(name) || 0) + (Number(row.total) || 0));
  });
  const max = Math.max(1, ...merged.values());
  const points = [];
  const unplaced = [];
  merged.forEach((total, city) => {
    const c = COORDS[city];
    if (!c) { unplaced.push({ city, total }); return; }
    const x = pad + ((c[1] - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * (width - pad * 2);
    const y = pad + ((BOUNDS.latMax - c[0]) / (BOUNDS.latMax - BOUNDS.latMin)) * (height - pad * 2);
    const r = 5 + Math.sqrt(total / max) * 22;
    points.push({ city, total, x: Math.round(x), y: Math.round(y), r: Math.round(r) });
  });
  points.sort((a, b) => b.r - a.r); // maiores atrás
  unplaced.sort((a, b) => b.total - a.total);
  return { points, unplaced };
}

// Regiões do estado (faixas aproximadas de longitude), só como referência visual
const REGIONS = [
  { label: 'Sertão do São Francisco', lon: -40.3 },
  { label: 'Sertão', lon: -38.6 },
  { label: 'Agreste', lon: -36.4 },
  { label: 'Mata', lon: -35.45 },
  { label: 'Metropolitana', lon: -34.98 }
];
function regionLabels(width, pad = 24) {
  return REGIONS.map((r) => ({
    label: r.label,
    x: Math.round(pad + ((r.lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * (width - pad * 2))
  }));
}

// Mesorregião aproximada de cada cidade (pela posição), para o relatório por região
const METRO = new Set(['Recife', 'Olinda', 'Jaboatão dos Guararapes', 'Paulista', 'Cabo de Santo Agostinho', 'Camaragibe',
  'São Lourenço da Mata', 'Moreno', 'Igarassu', 'Abreu e Lima', 'Ipojuca', 'Ilha de Itamaracá', 'Itapissuma', 'Araçoiaba', 'Fernando de Noronha']);
const REGION_ORDER = ['Metropolitana', 'Mata', 'Agreste', 'Sertão', 'São Francisco'];
function regionOf(rawCity) {
  const city = normalizeMunicipio(rawCity);
  if (!city) return null;
  if (METRO.has(city)) return 'Metropolitana';
  const c = COORDS[city];
  if (!c) return null;
  const lon = c[1];
  if (lon > -35.62) return 'Mata';
  if (lon > -37.0) return 'Agreste';
  if (c[0] < -8.45 && lon < -38.1) return 'São Francisco';
  return 'Sertão';
}
// Recebe [{ city, total }] e agrupa por região, com as cidades de cada uma
function groupByRegion(rows) {
  const map = new Map(REGION_ORDER.map((r) => [r, { region: r, total: 0, cities: new Map() }]));
  const other = { region: 'Outras cidades', total: 0, cities: new Map() };
  rows.forEach((row) => {
    const n = Number(row.total) || 0;
    if (!n) return;
    const name = normalizeMunicipio(row.city) || String(row.city || '').trim() || 'Sem cidade';
    const g = map.get(regionOf(row.city)) || other;
    g.total += n;
    g.cities.set(name, (g.cities.get(name) || 0) + n);
  });
  const list = [...map.values(), other].filter((g) => g.total).map((g) => ({
    region: g.region, total: g.total,
    cities: [...g.cities.entries()].map(([city, total]) => ({ city, total })).sort((a, b) => b.total - a.total)
  }));
  const grand = list.reduce((t, g) => t + g.total, 0);
  return { regions: list.map((g) => ({ ...g, pct: grand ? Math.round((g.total / grand) * 100) : 0 })), grand };
}

module.exports = { buildMapPoints, regionLabels, COORDS, regionOf, groupByRegion };
