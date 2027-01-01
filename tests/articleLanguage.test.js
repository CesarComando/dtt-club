import test from 'node:test'
import assert from 'node:assert/strict'
import { articleText, articleForReader } from '../src/lib/articleLanguage.js'

const row = Object.freeze({ id: 46, category: 'news', members_only: false, published: true,
  title: '[LV] Janvāris [RU] Январь [EN] January',
  lead: '[RU] Рига [EN] Riga [LV] Rīga',
  body: '[EN]\n## Open mats\n\n- Satori Dojo\n\n[LV]\n## Atvērtie treniņi\n\n- Satori Dojo\n\n[RU]\n## Открытые ковры\n\n- Satori Dojo' })

for (const [lang, title, lead, heading] of [
  ['lv', 'Janvāris', 'Rīga', 'Atvērtie treniņi'],
  ['ru', 'Январь', 'Рига', 'Открытые ковры'],
  ['en', 'January', 'Riga', 'Open mats'],
]) {
  test('list card and article use ' + lang + ' regardless of section order', () => {
    const view = articleForReader(row, lang)
    assert.deepEqual(view, { ...row, title, lead, body: '## ' + heading + '\n\n- Satori Dojo' })
    assert.equal(articleForReader({ title: row.title, lead: row.lead }, lang).lead, lead)
    assert.equal(articleText(row.body.replaceAll('\n', '\r\n'), lang).split('\r')[0], '## ' + heading)
  })
}
test('plain text, missing records, incomplete and repeated language sets stay intact', () => {
  for (const raw of [null, undefined, '', '2027 · Sacensību kalendārs / Календарь соревнований',
    'See [LV] Rīga [RU] Рига [EN] Riga', '[LV] A [RU] B', '[LV] A [LV] B [EN] C', '[LV] A [EN] B [RU] ']) {
    assert.equal(articleText(raw, 'lv'), raw)
  }
  assert.equal(articleForReader(null, 'ru'), null)
  assert.equal(articleText(row.title, 'et'), row.title)
  assert.match(row.body, /\[RU\]/)
})
