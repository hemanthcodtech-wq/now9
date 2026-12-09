const TELUGU_SCRIPT_REGEX = /[\u0C00-\u0C7F]/;

/**
 * Normalize raw language codes or labels to 'te' (Telugu) or 'en' (English).
 */
export function normalizeContentLanguage(lang, fallbackText = '') {
  const raw = String(lang || '').trim().toLowerCase();
  if (raw === 'te' || raw === 'telugu' || lang === 'తెలుగు') return 'te';
  if (raw === 'en' || raw === 'english' || raw === 'eng') return 'en';
  if (fallbackText && TELUGU_SCRIPT_REGEX.test(String(fallbackText))) return 'te';
  return 'en';
}

export function isTeluguContent(lang, fallbackText = '') {
  return normalizeContentLanguage(lang, fallbackText) === 'te';
}

export function getLanguageMeta(lang, fallbackText = '') {
  const code = normalizeContentLanguage(lang, fallbackText);
  return code === 'te'
    ? { code: 'te', label: 'తెలుగు (Telugu)', short: 'తెలుగు', flag: '🇮🇳', isTelugu: true }
    : { code: 'en', label: 'English', short: 'EN', flag: '🇬🇧', isTelugu: false };
}

/**
 * Pick best text based on item's authored language and citizen preference.
 */
export function getLocalizedText(primaryText = '', teluguText = '', itemLanguage = '', userLangPref = 'all') {
  const primary = String(primaryText || '').trim();
  const telugu = String(teluguText || '').trim();
  const itemCode = normalizeContentLanguage(itemLanguage, primary);

  if (userLangPref === 'te') {
    return telugu || primary;
  }
  if (userLangPref === 'en') {
    if (itemCode === 'en') return primary || telugu;
    return primary || telugu;
  }
  if (itemCode === 'te') {
    return telugu || primary;
  }
  return primary || telugu;
}
