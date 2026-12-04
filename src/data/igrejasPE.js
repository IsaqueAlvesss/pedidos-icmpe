// Igrejas de Pernambuco: código, nome e pastor (relação enviada pela equipe em 03/12/2026).
// MURIBECA não está aqui porque não tem código localizado.
// Dois nomes de pastor vieram cortados na relação (incompleto: true): o pastor confere e completa no formulário.
const RAW = [
  ['150071', 'PANELAS - CENTRO', 'MANOEL JOSÉ DA SILVA'],
  ['150002', 'BELÉM DE MARIA', 'MANOEL JOSÉ DA SILVA'],
  ['150138', 'VELOSO BONITO', 'CÍCERO DE BARROS DA SILVA'],
  ['150142', 'INOCOOP', 'LENILSON ABILIO DA SILVA'],
  ['150051', 'COHAB III', 'MARCONE FRANCISCO DA SILVA'],
  ['150132', 'SANTA ROSA II', 'SALVIO JOSE DA SILVA'],
  ['150063', 'JARDIM BRASIL II', 'FREDERICO DE MORAES BEZERRA'],
  ['150082', 'MORENO', 'REGINILSON ELIAS DE SANTANA'],
  ['150031', 'CURADO IV', 'REGINILSON ELIAS DE SANTANA'],
  ['150006', 'CUSTÓDIA - CENTRO', 'EDUARDO DE LUCENA ALBUQUERQUE'],
  ['150003', 'PETRÓPOLIS', 'MARCONE FRANCISCO DA SILVA'],
  ['150052', 'JARDIM PANORAMA', 'EDILSON LOPES DE MELO'],
  ['150012', 'JARDIM ATLÂNTICO', 'VALMIR DOS SANTOS SILVA'],
  ['150060', 'PINA', 'VICTOR DANILO DE AZEVEDO SILVA'],
  ['150058', 'CANDEIAS', 'JESINIEL ALEXANDRE DA SILVA'],
  ['150046', 'SÃO LOURENÇO DA MATA', 'SERGIO ANDRE DA SILVA'],
  ['150057', 'CUPIRA I', 'VALDIR BALBINO DA SILVA'],
  ['150043', 'VASSOURAL', 'EDILSON LOPES DE MELO'],
  ['150064', 'COQUEIRAL', 'ESMERALDO ALVES DOS SANTOS'],
  ['150084', 'JARDIM PIEDADE', 'FELIPE JOSE SALOMÃO DE ALBUQUERQU', true],
  ['150018', 'BOA VIAGEM', 'VICTOR DANILO DE AZEVEDO SILVA'],
  ['150061', 'LACERDÓPOLIS / GARANHUNS', 'JOÃO CARLOS MONTEIRO'],
  ['150007', 'HELIÓPOLIS / GARANHUNS', 'JOÃO CARLOS MONTEIRO'],
  ['150008', 'CARAÍBAS / ARCOVERDE', 'REGIVALDO ELIAS DE SANTANA'],
  ['150029', 'SANTA CRUZ DO CAPIBARIBE', 'PAULO ROBERTO LIMA DE SOUSA'],
  ['150005', 'AFOGADOS', 'JEISEL FERREIRA DE LIMA'],
  ['150085', 'BARREIROS', 'ARNALDO LOURENÇO DE SANTANA'],
  ['150020', 'CAVALEIRO', 'SERGIO ANDRE DA SILVA'],
  ['150048', 'JUPI - CENTRO', 'IVANILDO VIANA DE MELO'],
  ['150030', 'BOA VISTA / GARANHUNS', 'JOSÉ MARQUES MELO'],
  ['150141', 'MANOEL SHEL - GARANHUNS', 'LUCIO FLAVIO DA COSTA LIRA'],
  ['150143', 'JK', 'REGIVALDO ELIAS DE SANTANA'],
  ['150040', 'VILA KENNEDY', 'SILAS DA SILVA ALVES'],
  ['150039', 'ROSARINHO', 'FREDERICO DE MORAES BEZERRA'],
  ['150098', 'VÁRZEA', 'JOSÉ ALMIR LIMA DE SOUSA'],
  ['150023', 'ENGENHO DO MEIO', 'MYRON CORDEIRO CAVALCANTI'],
  ['150059', 'SETÚBAL', 'VICTOR DANILO DE AZEVEDO SILVA'],
  ['150047', 'CABO DE SANTO AGOSTINHO', 'JADSON JOSÉ GUIMARÃES DIAS'],
  ['150110', 'VILA DA COHAB', 'CARLOS JOSÉ FERREIRA DA SILVA'],
  ['150044', 'BOA VISTA I', 'EDILSON LOPES DE MELO'],
  ['150120', 'SANTA ROSA I', 'SALVIO JOSE DA SILVA'],
  ['150062', 'VILA DOS BANCÁRIOS', 'JOSÉ ROBSON DIAS'],
  ['150123', 'ILHA DE ITAMARACÁ', 'JOÃO CARLOS TEIXEIRA DE MELO'],
  ['150041', 'MASSANGANA', 'JOEL CARNEIRO DE SOUZA'],
  ['150022', 'PONTE DOS CARVALHOS', 'CARLOS DE ALBUQUERQUE DE MELO NET', true],
  ['150049', 'CAJÁ/VITÓRIA', 'REGINILSON ELIAS DE SANTANA'],
  ['150025', 'RIO DOCE', 'VALMIR DOS SANTOS SILVA'],
  ['150050', 'PAU AMARELO - CENTRO', 'CICERO JORGE CALADO TAVEIRA'],
  ['150139', 'MARCO FREIRE', 'ADERSON BOMFIM DE QUEIROZ'],
  ['150026', 'COHAB - CABO', 'EVILÁSIO DA SILVA SALES'],
  ['150001', 'BOA VISTA / ARCOVERDE', 'LEONARDO DE MORAIS DA SILVA'],
  ['150036', 'BONITO - JOAQUIM NABUCO', 'CÍCERO DE BARROS DA SILVA'],
  ['150028', 'MAURÍCIO DE NASSAU', 'JOSEILDO ALVES DA SILVA'],
  ['150017', 'BOA VISTA II', 'SALVIO JOSE DA SILVA'],
  ['150010', 'JARDIM SÃO PAULO', 'JOSÉ ROBSON DIAS'],
  ['150033', 'MARANGUAPE', 'EDIVALDO MARTINS PAIVA'],
  ['150109', 'ALIANÇA', 'IRANILDO FERREIRA DE LIMA'],
  ['150076', 'IBURA', 'VICTOR DANILO DE AZEVEDO SILVA']
];

// "SÃO LOURENÇO DA MATA" -> "São Lourenço da Mata"; mantém siglas e romanos (JK, II, III, IV).
const SMALL = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
const KEEP = new Set(['JK', 'I', 'II', 'III', 'IV', 'V']);
function titleCase(text) {
  return String(text).split(/(\s+|\/|-)/).map((part, i) => {
    if (!/[A-Za-zÀ-ú]/.test(part)) return part;
    if (KEEP.has(part)) return part;
    const lower = part.toLocaleLowerCase('pt-BR');
    if (i > 0 && SMALL.has(lower)) return lower;
    return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
  }).join('');
}

// Cidade de cada igreja (relação atualizada em 03/12/2026)
const CIDADES = {"150001":"Arcoverde", "150002":"Belém de Maria", "150003":"Caruaru", "150005":"Recife", "150006":"Custódia", "150007":"Garanhuns", "150008":"Arcoverde", "150010":"Recife", "150012":"Olinda", "150017":"Caruaru", "150018":"Recife", "150020":"Jaboatão dos Guararapes", "150022":"Cabo de Santo Agostinho", "150023":"Recife", "150025":"Olinda", "150026":"Cabo de Santo Agostinho", "150028":"Caruaru", "150029":"Santa Cruz do Capibaribe", "150030":"Garanhuns", "150031":"Jaboatão dos Guararapes", "150033":"Paulista", "150036":"Bonito", "150039":"Recife", "150040":"Caruaru", "150041":"Jaboatão dos Guararapes", "150043":"Caruaru", "150044":"Caruaru", "150046":"São Lourenço da Mata", "150047":"Cabo de Santo Agostinho", "150048":"Jupi", "150049":"Vitória de Santo Antão", "150050":"Correntes", "150051":"Caruaru", "150052":"Caruaru", "150057":"Cupira", "150058":"Jaboatão dos Guararapes", "150059":"Recife", "150060":"Recife", "150061":"Garanhuns", "150062":"Recife", "150063":"Olinda", "150064":"Recife", "150071":"Panelas", "150076":"Recife", "150082":"Moreno", "150084":"Jaboatão dos Guararapes", "150085":"Barreiros", "150098":"Recife", "150109":"Aliança", "150110":"Bonito", "150120":"Caruaru", "150123":"Ilha de Itamaracá", "150132":"Caruaru", "150138":"Bonito", "150139":"Jaboatão dos Guararapes", "150141":"Garanhuns", "150142":"Caruaru", "150143":"Arcoverde"};

const IGREJAS_PE = new Map(RAW.map(([code, name, pastor, incompleto]) => [code, {
  city: CIDADES[code] || '',
  church_code: code,
  church_name: `ICM ${titleCase(name)}`,
  pastor_name: titleCase(pastor),
  pastor_incompleto: Boolean(incompleto)
}]));

function findIgreja(code) {
  return IGREJAS_PE.get(String(code || '').replace(/\D/g, '')) || null;
}

module.exports = { IGREJAS_PE, findIgreja, titleCase };
