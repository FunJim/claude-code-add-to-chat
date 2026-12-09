// Fitting text into terminal cells.

/**
 * Cells a character takes in the terminal: two for East Asian wide ones and
 * for emoji drawn as emoji by default (🚀 📎), one for the rest — symbols
 * such as ⏺ ✚ ✕ ⎿ ① stay one cell wide.
 */
export function cells(c: string): number {
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}/u.test(c) ? 2 : 1
}

/** Cells a string takes. */
export function width(text: string): number {
  return [...text].reduce((n, c) => n + cells(c), 0)
}

/** The text with its runs of whitespace, line ends too, as single spaces. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * The rows `text` takes wrapped at `room` cells (at least 1), as a terminal
 * wraps words: a word goes to the next row whole, and one longer than a row
 * starts one and is cut into rows. Each line of the text starts a row.
 */
export function wrappedRows(text: string, room: number): number {
  const max = Math.max(1, room)
  let rows = 0
  for (const line of text.split('\n')) {
    rows += 1
    let used = 0
    for (const word of line.split(' ')) {
      const w = width(word)
      const gap = used === 0 ? 0 : 1
      // A space where a row ends takes no row of its own.
      if (w === 0 || used + gap + w <= max) {
        used += gap + w
        continue
      }
      if (used > 0) rows += 1
      rows += Math.ceil(w / max) - 1
      used = w - (Math.ceil(w / max) - 1) * max
    }
  }
  return rows
}

/** The text on one line, cut with … to fit `room` cells (at least 2). */
export function preview(text: string, room: number): string {
  const line = oneLine(text)
  if (width(line) <= room) return line
  const chars = [...line]
  let used = 1
  let cut = 0
  while (cut < chars.length && used + cells(chars[cut]!) <= Math.max(2, room)) used += cells(chars[cut++]!)
  return `${chars.slice(0, cut).join('')}…`
}
