const ACTIVE_APPROVED = ['APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO', 'OS_COMBENS_GERADA'];

function parsePlanning(body) {
  const yearText = String(body.planning_year || '').trim();
  const semesterText = String(body.planning_semester || '').trim();
  const year = yearText ? Number(yearText) : null;
  const semester = semesterText ? Number(semesterText) : null;
  const note = String(body.public_technical_note || '').trim();
  if ((yearText && (!/^\d{4}$/.test(yearText) || year < 2020 || year > 2100)) ||
      (semesterText && !['1', '2'].includes(semesterText)) || (semester && !year) || note.length > 4000) {
    throw new Error('Informe ano de 2020 a 2100, semestre válido e mensagem de até 4000 caracteres. O semestre exige um ano.');
  }
  return { year, semester, note: note || null };
}

function attentionReason(row) {
  const reasons = [];
  if (row.urgent_at) reasons.push('Urgente: ' + (row.urgent_reason || 'marcado pela equipe'));
  if (['Critica', 'Alta'].includes(row.issue_severity)) reasons.push('Gravidade ' + (row.issue_severity === 'Critica' ? 'crítica' : 'alta'));
  if (!row.planning_year || !row.planning_semester) reasons.push('Planejamento a definir');
  if (Number(row.days_waiting) >= 30) reasons.push('Sem atualização há ' + row.days_waiting + ' dias');
  return reasons.join(' · ') || 'Atendimento planejado';
}

function groupPlanning(rows, year) {
  return [
    { title: 'Urgências — atender primeiro', rows: rows.filter(r => r.urgent_at) },
    { title: '1º semestre de ' + year, rows: rows.filter(r => !r.urgent_at && Number(r.planning_year) === year && Number(r.planning_semester) === 1) },
    { title: '2º semestre de ' + year, rows: rows.filter(r => !r.urgent_at && Number(r.planning_year) === year && Number(r.planning_semester) === 2) },
    { title: 'Planejamento a definir', rows: rows.filter(r => !r.urgent_at && (!r.planning_year || !r.planning_semester)) }
  ];
}

module.exports = { ACTIVE_APPROVED, parsePlanning, attentionReason, groupPlanning };
