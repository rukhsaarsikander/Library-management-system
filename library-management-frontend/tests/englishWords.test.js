import assert from 'node:assert/strict'
import test from 'node:test'
import { isEnglishWords } from '../src/utils/englishWords.js'

test('allows English words separated by spaces', () => {
  assert.equal(isEnglishWords('Library'), true)
  assert.equal(isEnglishWords('The Great Gatsby'), true)
  assert.equal(isEnglishWords('Mary  Shelley'), true)
})

test('rejects digits, punctuation, non-English letters, and edge spaces', () => {
  for (const value of ['Book 2', "O'Reilly", 'Anne-Marie', 'Café', ' Book', 'Book ', 'Book\n']) {
    assert.equal(isEnglishWords(value), false, `${value} should be rejected`)
  }
})
