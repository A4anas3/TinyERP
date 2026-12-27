/**
 * Returns the number in international digits for tel: and wa.me links (Indian numbers get 91),
 * or null when it cannot be dialled.
 */
export function dialNumber(phone) {
  const text = String(phone ?? '').trim();
  const national = text.replace(/\D/g, '').replace(/^0(?=\d{10}$)/, '');
  const number = national.length === 10 && !text.startsWith('+') ? `91${national}` : national;
  return /^[1-9]\d{7,14}$/.test(number) ? number : null;
}
