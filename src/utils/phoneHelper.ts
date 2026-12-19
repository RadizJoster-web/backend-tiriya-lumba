export function normalizePhone(raw: string): string {
  const digits = raw.trim().replace(/[\s\-().]/g, '');
  if (digits.startsWith('+62')) return '0' + digits.slice(3);
  if (digits.startsWith('62')) return '0' + digits.slice(2);
  return digits;
}

export function buildPhoneVariants(raw: string): string[] {
  const trimmed = raw.trim();
  const norm = normalizePhone(trimmed);
  const variants = new Set<string>([trimmed, norm]);
  if (norm.startsWith('0')) {
    const rest = norm.slice(1);
    variants.add(`62${rest}`);
    variants.add(`+62${rest}`);
  }
  return Array.from(variants).filter(Boolean);
}
