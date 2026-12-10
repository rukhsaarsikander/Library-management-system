export function escapeCsvCell(value) {
  const text = String(value ?? '')
  const safeText = typeof value === 'string' && /^\s*[=+\-@]/u.test(text)
    ? `'${text}`
    : text

  return `"${safeText.replaceAll('"', '""')}"`
}
