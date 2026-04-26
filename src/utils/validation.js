function normalizePhone(value) {
  if (!value) return '';
  return value.toString().trim();
}

function isValidPhone(value) {
  if (!value) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

module.exports = {
  normalizePhone,
  isValidPhone
};
