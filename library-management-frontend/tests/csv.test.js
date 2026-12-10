import assert from 'node:assert/strict'
import test from 'node:test'
import { escapeCsvCell } from '../src/utils/csv.js'

test('neutralizes spreadsheet formulas after leading whitespace and control characters', () => {
  assert.equal(escapeCsvCell('=HYPERLINK("https://example.test")'), "\"'=HYPERLINK(\"\"https://example.test\"\")\"")
  assert.equal(escapeCsvCell('\t@SUM(1,1)'), "\"'\t@SUM(1,1)\"")
  assert.equal(escapeCsvCell('  -1+1'), "\"'  -1+1\"")
})

test('preserves ordinary strings and numeric values while escaping CSV quotes', () => {
  assert.equal(escapeCsvCell('A "good" book'), `"A ""good"" book"`)
  assert.equal(escapeCsvCell(-12), '"-12"')
})
