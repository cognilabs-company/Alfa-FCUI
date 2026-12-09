// @ts-nocheck
/**
 * Nationality (millati) is picked from a fixed list instead of typed, because
 * the backend chooses the parent-SMS language from it: only an exact
 * "Qoraqalpoq" reliably routes to the Karakalpak template, and a typo would
 * silently send the Uzbek one. The stored value stays the Uzbek word; only the
 * label is translated.
 */
export const NATIONALITIES = [
  { value: "O'zbek", uz: "O'zbek", ru: 'Узбек' },
  { value: 'Qoraqalpoq', uz: 'Qoraqalpoq', ru: 'Каракалпак' },
  { value: 'Rus', uz: 'Rus', ru: 'Русский' },
  { value: 'Qozoq', uz: 'Qozoq', ru: 'Казах' },
  { value: 'Tojik', uz: 'Tojik', ru: 'Таджик' },
  { value: 'Turkman', uz: 'Turkman', ru: 'Туркмен' },
  { value: 'Qirg\'iz', uz: "Qirg'iz", ru: 'Киргиз' },
  { value: 'Boshqa', uz: 'Boshqa', ru: 'Другое' },
];

/**
 * Options for a SearchableSelect. A value saved before the list existed (free
 * text) is kept as its own option, so opening and saving an old record never
 * rewrites it behind the user's back.
 */
export function nationalityOptions(lang, current) {
  const opts = NATIONALITIES.map(n => ({ value: n.value, label: lang === 'ru' ? n.ru : n.uz }));
  const cur = (current ?? '').trim();
  if (cur && !NATIONALITIES.some(n => n.value === cur)) opts.push({ value: cur, label: cur });
  return opts;
}
