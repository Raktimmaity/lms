import JSZip from 'jszip'
import { SaxesParser } from 'saxes'

// Read only worksheet values when the full Excel reader cannot load a workbook.
async function parsePart(zip, path, open, close = () => {}, text = () => {}) {
  const part = zip.file(path)
  if (!part) throw new Error('Missing workbook part: ' + path)
  const parser = new SaxesParser()
  parser.on('opentag', ({ name, attributes }) => open(name.split(':').pop(), attributes))
  parser.on('closetag', ({ name }) => close(name.split(':').pop()))
  parser.on('text', text)
  parser.on('cdata', text)
  parser.write(await part.async('string')).close()
}

async function questionPath(zip) {
  const sheets = []
  await parsePart(zip, 'xl/workbook.xml', (tag, attrs) => {
    if (tag === 'sheet') sheets.push(attrs)
  })
  const sheet = sheets.find(({ name }) => name.trim().toLowerCase() === 'questions') ?? sheets[0]
  const id = Object.entries(sheet ?? {}).find(([key]) => key === 'id' || key.endsWith(':id'))?.[1]
  let path
  await parsePart(zip, 'xl/_rels/workbook.xml.rels', (tag, attrs) => {
    if (tag !== 'Relationship' || attrs.Id !== id || attrs.TargetMode === 'External') return
    path = 'xl/' + attrs.Target.replace(/^(?:\/xl\/|\.\/)/, '')
  })
  if (!path) throw new Error('No worksheet found.')
  return path
}

async function strings(zip) {
  const values = []
  if (!zip.file('xl/sharedStrings.xml')) return values
  let inText = false
  await parsePart(zip, 'xl/sharedStrings.xml', (tag) => {
    if (tag === 'si') values.push('')
    if (tag === 't') inText = true
  }, (tag) => {
    if (tag === 't') inText = false
  }, (value) => {
    if (inText) values[values.length - 1] += value
  })
  return values
}

export async function readQuestionSheet(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const path = await questionPath(zip)
  const shared = await strings(zip)
  const rows = new Map()
  let cell
  let reading = false
  await parsePart(zip, path, (tag, attrs) => {
    if (tag === 'c') {
      const match = /^([A-J])([1-9][0-9]*)$/.exec(attrs.r)
      if (match) cell = { column: match[1].charCodeAt(0) - 65, row: Number(match[2]), address: attrs.r, type: attrs.t, text: '' }
    }
    if (!cell) return
    if (tag === 'f' || cell.type === 'e') cell.invalid = true
    if (tag === 'v' || tag === 't') reading = true
  }, (tag) => {
    if (tag === 'v' || tag === 't') reading = false
    if (tag !== 'c' || !cell) return
    const { row, column, text, type, address, invalid } = cell
    cell = undefined
    if (!text && !invalid) return
    if (!rows.has(row)) rows.set(row, Array(10).fill(''))
    let value = text
    if (type === 's') value = shared[Number(text)]
    if (type === 'b') value = text === '1' ? 'True' : 'False'
    if (invalid || value === undefined) throw new Error('Use a plain value in cell ' + address + '.')
    rows.get(row)[column] = value.trim()
  }, (value) => {
    if (cell && reading) cell.text += value
  })
  return rows
}
