import test from 'node:test'
import assert from 'node:assert/strict'
import { actualsTSV, readPlan } from '../src/lib/budgetExchange.js'

const data = [{ key: '2027-12', income_bank: 0, income_app: -100, expenses: 85, name: 'Private' },
  { key: '2027-01', income_bank: 12345, income_app: 11, expenses: 0 },
  { key: '2026-12', income_bank: 900, income_app: 900, expenses: 900 }]
test('exports 12 ordered months with exact cents and no personal fields', () => {
  const lines = actualsTSV('2027', data).split('\n')
  assert.equal(lines.length, 12)
  assert.equal(lines[0], '202701\t12345\t11\t0')
  assert.equal(lines[1], '202702\t\t\t')
  assert.equal(lines[11], '202712\t0\t-100\t85')
  assert.throws(() => actualsTSV('2027', [{ ...data[0], expenses: null }]))
})
const plan = Array.from({ length: 12 }, (_, i) => (202701+i) + (i ? '\t\t' : '\t20000\t0')).join('\r\n')
test('accepts a partial year with zero expense, Windows line endings and trailing newline', () => {
  assert.deepEqual(readPlan('2027', plan+'\r\n'), [{ key:'2027-01', income:20000, expense:0 }])
})
test('rejects wrong year, duplicate periods, missing amounts, non-integers and empty plans', () => {
  assert.equal(readPlan('2026', plan), null)
  for (const invalid of [plan.replace('02\t','01\t'),plan.slice(8),...['','2,8','-2','1e5','=1','99999999999999999999'].map(v => plan.replace('20000',v)),plan.replace('20000\t0','\t')]) {
    assert.equal(readPlan('2027', invalid), null)
  }
})
