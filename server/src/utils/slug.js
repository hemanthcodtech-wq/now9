export function slugify(text, suffix = '') {
  const base = String(text || 'item')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
  return suffix ? `${base}-${suffix}` : base;
}
