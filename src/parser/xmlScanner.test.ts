import { describe, expect, it } from 'vitest'
import { XmlTagScanner, getAttribute, parseAttributes } from './xmlScanner'

function scan(chunks: string[]) {
  const events: string[] = []
  const s = new XmlTagScanner({
    open: (name, selfClosing, getTag) => events.push(`${selfClosing ? 'empty' : 'open'}:${name}:${getAttribute(getTag(), 'v') ?? ''}`),
    close: (name) => events.push(`close:${name}`),
  })
  for (const c of chunks) s.write(c)
  expect(s.end()).toBe(true)
  return events
}

describe('XmlTagScanner', () => {
  const doc = `<?xml version="1.0"?>
<!DOCTYPE HealthData [
<!-- comment with <tags> inside -->
<!ELEMENT HealthData (Record)*>
]>
<HealthData>
 <Record v="1"/>
 <Workout v="a>b">
  <Stat v="2"/>
 </Workout>
</HealthData>`

  const expected = ['open:HealthData:', 'empty:Record:1', 'open:Workout:a>b', 'empty:Stat:2', 'close:Workout', 'close:HealthData']

  it('reports tags in order, ignoring DOCTYPE and comments', () => {
    expect(scan([doc])).toEqual(expected)
  })

  it('gives the same result however the text is split into chunks', () => {
    for (const size of [1, 2, 3, 7, 13, 50]) {
      const chunks: string[] = []
      for (let i = 0; i < doc.length; i += size) chunks.push(doc.slice(i, i + size))
      expect(scan(chunks)).toEqual(expected)
    }
  })
})

describe('attributes', () => {
  it('parses and decodes entities', () => {
    const tag = `Record type="X" device="&lt;&lt;HKDevice&gt;, name:Apple Watch&gt;" sourceName="Pat&apos;s Watch"`
    expect(parseAttributes(tag)).toEqual({ type: 'X', device: '<<HKDevice>, name:Apple Watch>', sourceName: "Pat's Watch" })
    expect(getAttribute(tag, 'type')).toBe('X')
    expect(getAttribute(tag, 'missing')).toBeNull()
  })

  it('does not confuse an attribute with a longer name ending the same way', () => {
    expect(getAttribute('Workout workoutActivityType="Run" type="Y"', 'type')).toBe('Y')
  })
})
