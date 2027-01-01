// Editors keep the full plain text. Only a complete, explicitly marked set
// of translations is projected onto the reader's current interface language.
export function articleText(value, language) {
  if (typeof value !== 'string' || !/^\s*\[(LV|RU|EN)\]\s/.test(value)) return value
  const parts = value.trim().split(/(?:^|\s+)\[(LV|RU|EN)\]\s+/)
  if (parts.length !== 7 || parts[0] !== '') return value
  const translations = new Map()
  for (let i = 1; i < parts.length; i += 2) {
    const text = parts[i + 1].trim()
    if (!text || translations.has(parts[i])) return value
    translations.set(parts[i], text)
  }
  return translations.get(language.toUpperCase()) ?? value
}

export function articleForReader(article, language) {
  if (!article) return article
  return { ...article, title: articleText(article.title, language),
    lead: articleText(article.lead, language), body: articleText(article.body, language) }
}
