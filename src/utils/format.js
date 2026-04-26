function formatDate(date) {
  if (!date) return '-';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(d);
}

function formatDateTime(date) {
  if (!date) return '-';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

const categoryLabels = {
  Projecao: 'Projeção',
  Informatica: 'Informática',
  Mobiliario: 'Mobiliário'
};

const priorityLabels = {
  Media: 'Média'
};

function formatCategory(value) {
  if (!value) return '-';
  return categoryLabels[value] || value;
}

function formatPriority(value) {
  if (!value) return '-';
  return priorityLabels[value] || value;
}

function formatCurrency(value) {
  if (value === null || typeof value === 'undefined' || value === '') return '-';
  const num = Number(value);
  if (Number.isNaN(num)) return '-';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(num);
}

module.exports = {
  formatDate,
  formatDateTime,
  formatCategory,
  formatPriority,
  formatCurrency
};
