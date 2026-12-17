/**
 * A tiny streaming XML tag scanner.
 *
 * Apple Health exports can be 1 GB+ of XML, far too big to load as one
 * document. Instead we feed the text in chunks and report each tag as we
 * see it. We never build a tree, so memory stays flat no matter the size.
 *
 * It only understands what the Health export uses: elements, attributes,
 * comments, the <?xml?> declaration and the inline DOCTYPE. Text content
 * between tags is ignored (the export keeps all its data in attributes).
 */
export interface TagHandler {
  /**
   * Called for every opening or self-closing tag.
   * `getTag()` returns the raw text between `<` and `>`; it is lazy so that
   * the millions of tags we don't care about cost almost nothing.
   */
  open(name: string, selfClosing: boolean, getTag: () => string): void
  /** Called for every closing tag such as `</Workout>`. */
  close(name: string): void
}

const SPACE = 32
const TAB = 9
const LF = 10
const CR = 13
const SLASH = 47

export class XmlTagScanner {
  private rest = ''
  private handler: TagHandler

  constructor(handler: TagHandler) {
    this.handler = handler
  }

  /** Feed the next chunk of decoded text. */
  write(chunk: string): void {
    const s = this.rest.length > 0 ? this.rest + chunk : chunk
    const h = this.handler
    let i = 0

    for (;;) {
      const lt = s.indexOf('<', i)
      if (lt === -1) {
        i = s.length
        break
      }

      // Comments can contain '<' and '>', so skip them whole.
      if (s.startsWith('<!--', lt)) {
        const end = s.indexOf('-->', lt + 4)
        if (end === -1) {
          i = lt
          break
        }
        i = end + 3
        continue
      }

      // Find the closing '>' that is not inside a quoted attribute value.
      let gt = s.indexOf('>', lt + 1)
      while (gt !== -1 && hasOpenQuote(s, lt + 1, gt)) {
        gt = s.indexOf('>', gt + 1)
      }
      if (gt === -1) {
        // Tag continues in the next chunk.
        i = lt
        break
      }

      const first = s.charCodeAt(lt + 1)
      if (first === 33 /* ! */ || first === 63 /* ? */) {
        // <!DOCTYPE ...>, <!ELEMENT ...>, <?xml ...?>: nothing we need.
      } else if (first === SLASH) {
        h.close(s.slice(lt + 2, gt).trim())
      } else {
        let j = lt + 1
        for (; j < gt; j++) {
          const c = s.charCodeAt(j)
          if (c === SPACE || c === TAB || c === LF || c === CR || c === SLASH) break
        }
        const name = s.slice(lt + 1, j)
        const selfClosing = s.charCodeAt(gt - 1) === SLASH
        const start = lt + 1
        const end = gt
        h.open(name, selfClosing, () => s.slice(start, end))
      }
      i = gt + 1
    }

    this.rest = s.slice(i)
  }

  /** Call once at the end; returns true if the input ended cleanly. */
  end(): boolean {
    const clean = this.rest.trim().length === 0
    this.rest = ''
    return clean
  }
}

/** True when an odd number of '"' appear in s[from, to). Uses indexOf hops, not a char loop. */
function hasOpenQuote(s: string, from: number, to: number): boolean {
  let count = 0
  let q = s.indexOf('"', from)
  while (q !== -1 && q < to) {
    count++
    q = s.indexOf('"', q + 1)
  }
  return (count & 1) === 1
}

const ATTR_RE = /([A-Za-z_][\w:.-]*)\s*=\s*"([^"]*)"/g

/** Parse `name="value"` pairs out of a raw tag string. */
export function parseAttributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  ATTR_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = ATTR_RE.exec(tag)) !== null) {
    out[m[1]] = m[2].includes('&') ? decodeEntities(m[2]) : m[2]
  }
  return out
}

/** Read a single attribute without parsing the rest. Returns null if absent. */
export function getAttribute(tag: string, name: string): string | null {
  const key = ' ' + name + '="'
  let k = tag.indexOf(key)
  if (k === -1) {
    // Also allow the attribute to sit right after a newline or tab.
    const m = new RegExp(`[\\s]${name}="`).exec(tag)
    if (!m) return null
    k = m.index
  }
  const start = k + key.length
  const end = tag.indexOf('"', start)
  if (end === -1) return null
  const v = tag.slice(start, end)
  return v.includes('&') ? decodeEntities(v) : v
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

export function decodeEntities(v: string): string {
  return v.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (_, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return String.fromCodePoint(code)
    }
    return ENTITIES[e]
  })
}
