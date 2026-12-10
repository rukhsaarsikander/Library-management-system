export const ENGLISH_WORDS_PATTERN = '[A-Za-z]+(?: +[A-Za-z]+)*'
export const ENGLISH_WORDS_MESSAGE = 'Use English letters and spaces between words only.'

const englishWordsPattern = new RegExp(`^${ENGLISH_WORDS_PATTERN}$`)

export function isEnglishWords(value) {
  return typeof value === 'string'
    && value === value.trim()
    && englishWordsPattern.test(value)
}
