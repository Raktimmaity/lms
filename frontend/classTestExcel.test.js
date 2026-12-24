import { sectionLayout } from './src/components/common/classTest.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { demoWorkbook, readQuestions } from './src/pages/organization/classTestExcel.js'

test('the Excel demo imports all six question types and their answer keys', async () => {
  const questions = await readQuestions(await demoWorkbook())
  assert.deepEqual(questions.map(({ type }) => type), ['mcq', 'multiple', 'boolean', 'fill', 'short', 'long'])
  assert.equal(questions[0].correctOption, 1)
  assert.deepEqual(questions[1].correctOptions, [0, 2])
  assert.equal(questions[2].correctOption, 0)
  assert.equal(questions[3].answer, 'children')
  assert.ok(questions[4].answer && questions[5].answer)
  assert.equal(questions.reduce((sum, question) => sum + question.points, 0), 12)
})

test('import rejects malformed rows and respects the remaining question limit', async () => {
  const buffer = await demoWorkbook()
  await assert.rejects(readQuestions(buffer, 5), /Row 7.*100 questions/)
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(buffer)
  const sheet = book.getWorksheet('Questions')
  for (const [cell, invalid, message] of [
    ['H2', 'E', /Row 2.*letter/],
    ['H3', 'A,A', /Row 3.*distinct/],
    ['H4', 'yes', /Row 4.*True or False/],
    ['H5', '', /Row 5.*correct answer/],
    ['C6', 0, /Row 6.*points/],
    ['C7', { formula: '1+1', result: 2 }, /Row 7.*C7/],
    ['A1', 'Changed', /headings/],
  ]) {
    const original = sheet.getCell(cell).value
    sheet.getCell(cell).value = invalid
    await assert.rejects(readQuestions(await book.xlsx.writeBuffer()), message)
    sheet.getCell(cell).value = original
  }
})

test('reads workbook XML with explicit namespace prefixes and native boolean answers', async () => {
  const demo = await demoWorkbook()
  const zip = await JSZip.loadAsync(demo)
  const path = 'xl/workbook.xml'
  const xml = await zip.file(path).async('string')
  zip.file(path, xml.replaceAll(/<(\/?)([a-zA-Z]+)/g, '<$1x:$2').replace('xmlns=', 'xmlns:x='))
  const sheet = 'xl/worksheets/sheet1.xml'
  const data = await zip.file(sheet).async('string')
  zip.file(sheet, data.replace(/<c r="H4".*?<\/c>/, '<c r="H4" t="b"><v>0</v></c>'))
  const expected = await readQuestions(demo)
  expected[2].correctOption = 1
  const workbook = await zip.generateAsync({ type: 'arraybuffer' })
  assert.deepEqual(await readQuestions(workbook), expected)
  await assert.rejects(readQuestions(workbook, 5), /Row 7.*100 questions/)
})

test('explains empty, non-Excel, encrypted or legacy files separately', async () => {
  await assert.rejects(readQuestions(new Uint8Array()), /empty/)
  await assert.rejects(readQuestions(new TextEncoder().encode('Type,Question,Points')), /not an Excel workbook/)
  await assert.rejects(readQuestions(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), /older Excel format or is encrypted/)
})

test('sectioned paper preserves instructions, marks, local numbering and answer keys', async () => {
  const questions = await readQuestions(await demoWorkbook(true))
  const layout = sectionLayout(questions)
  const sections = layout.filter(item => item.number === 1).map(item => item.section)
  assert.deepEqual(sections.map(s => s.letter), [...'ABCDEF'])
  assert.deepEqual(sections.map(s => s.total), [15, 15, 15, 15, 20, 10])
  assert.deepEqual(sections.map(s => s.length), [5, 5, 5, 9, 4, 1])
  assert.ok(sections[2].instructions)
  assert.ok(questions.every(q => q.correctOption != null || q.answer))
  assert.deepEqual(sectionLayout([{ points: 2 }]), [])
})
