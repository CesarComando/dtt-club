import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { selectSchedule } from '../src/lib/balticSchedule.js'

const data = JSON.parse(readFileSync(new URL('../src/data/baltic2027.json', import.meta.url)))
const view = (group, options) => selectSchedule(data, { group, ...options })
const find = (group, id) => view(group).events.filter(e => e.id === id)
test('IDs and event/date/city keys are unique', () => {
  const rows = view('all').events
  assert.equal(new Set(rows.map(e => e.id)).size, rows.length)
  assert.equal(new Set(rows.map(e => [e.date, e.name, e.city].join('|'))).size, rows.length)
})
test('exact dates first, both sections chronological', () => {
  const keys = data.events.map(e => (e.date.length === 7 ? '1' : '0') + e.date)
  assert.deepEqual(keys, [...keys].sort())
})
test('BCS 8 is listed once in each applicable group', () => {
  for (const g of ['all', 'mat', 'ring', 'mma']) assert.equal(find(g, 'dtt-2').length, 1)
})
test('free and unknown fees stay distinct', () => {
  assert.equal(find('ring', 'dtt-2')[0].fee, '0 €')
  assert.equal(find('ring', 'ring-0')[0].fee, undefined)
})
test('exclusive MMA and boxing events are not grappling entries', () => {
  assert.equal(find('mat', 'dtt-5').length + find('mat', 'ring-0').length, 0)
})
test('an unknown programme does not imply a discipline', () => {
  for (const group of ['mat', 'ring', 'mma']) assert(view(group).events.every(e => e.sports.length))
})
test('K-1 includes WAKO and non-WAKO fights', () => {
  const k1 = view('ring', { sport: 'k1' }).events
  assert(k1.some(e => e.wako) && k1.some(e => !e.wako))
  assert(view('ring', { sport: 'wako' }).events.every(e => e.wako))
})
test('tournaments spanning two months appear in both', () => {
  for (const month of ['09', '10']) assert(view('ring', { month }).events.some(e => e.id === 'ring-29'))
})
test('open mats include regular weekly times and one-off dates', () => {
  const { events, mats } = view('mat', { format: 'mats' })
  assert.equal(events.length, 0)
  assert(mats.some(m => m.dates.length) && mats.some(m => m.weekly.length))
})
test('January visits do not repeat in February', () => {
  const { mats } = view('mat', { month: '02' })
  assert(mats.every(m => m.weekly.length && !m.dates.length))
})
test('competitions filter removes camps, shows and open mats', () => {
  const { events, mats } = view('all', { format: 'competitions' })
  assert(events.every(e => !e.kind))
  assert.equal(mats.length, 0)
})
test('all external links use https', () => {
  for (const e of [...data.events, ...data.mats]) {
    for (const url of [e.url, e.registration, e.extra].filter(Boolean)) assert.equal(new URL(url).protocol, 'https:')
  }
})
