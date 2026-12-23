import { samplePaper } from './samplePaper.js'
import ExcelJS from 'exceljs'
import { questionLabels } from '../../components/common/classTest.js'
import { classTestQuestionsSchema } from './practiceQuestionsSchema.js'

const headers = ['Type', 'Question', 'Points', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct answer', 'Section title', 'Section instructions']
const examples = [
  ['mcq', 'Choose the past tense of go.', 1, 'Goes', 'Went', 'Gone', 'Going', 'B'],
  ['multiple', 'Which words are adjectives?', 2, 'Bright', 'Quickly', 'Gentle', 'They', 'A,C'],
  ['boolean', 'A sentence can end with a question mark.', 1, '', '', '', '', 'True'],
  ['fill', 'The plural of child is ___.', 1, '', '', '', '', 'children'],
  ['short', 'What is a synonym?', 2, '', '', '', '', 'A word with the same or a similar meaning as another word.'],
  ['long', 'Describe a rainy morning in three sentences.', 5, '', '', '', '', 'Look for three complete sentences with descriptive details and consistent tense.'],
]

function styleSheet(sheet, widths) {
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  widths.forEach((width, i) => {
    const column = sheet.getColumn(i + 1)
    column.width = width
    column.alignment = { wrapText: true, vertical: 'middle' }
  })
  sheet.eachRow((row, n) => {
    row.height = n === 1 ? 30 : 60
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 11, bold: n === 1, color: { argb: n === 1 ? 'FFFFFFFF' : 'FF172554' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: n === 1 ? 'FF3730A3' : n % 2 ? 'FFFFFFFF' : 'FFEEF2FF' } }
    })
  })
}

export async function demoWorkbook(sectioned = false) {
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('Questions')
  sheet.addRow(headers)
  sheet.addRows(sectioned ? samplePaper : examples.map((row) => [...row, questionLabels[row[0]]]))
  styleSheet(sheet, [18, 46, 11, 18, 18, 18, 18, 46, 32, 52])
  sheet.eachRow((row) => {
    if (row.number > 1) row.height = Math.min(400, Math.max(60, ...[2, 8, 10].map((column) => {
      const lines = row.getCell(column).text.split('\n')
      return lines.reduce((sum, line) => sum + 18 * Math.max(1, Math.ceil(line.length / 38)), 12)
    })))
  })
  for (let i = 2; i <= 101; i++) {
    sheet.getCell('A' + i).dataValidation = {
      type: 'list', formulae: ['"' + Object.keys(questionLabels).join(',') + '"'], showErrorMessage: true,
      error: 'Choose a question type from the list.',
    }
    sheet.getCell('C' + i).dataValidation = { type: 'whole', operator: 'between', formulae: [1, 100], showErrorMessage: true, error: 'Enter 1 to 100 points.' }
    sheet.getCell('H' + i).numFmt = '@'
  }
  const guide = book.addWorksheet('Instructions')
  guide.addRows([
    ['Field', 'How to complete the Questions sheet'],
    ['Getting started', 'Replace the example rows with your own questions. Delete unused examples. Keep the header row. Upload an .xlsx file with up to 100 questions.'],
    ['Section title', 'Start a section by entering a title in column I on its first question. Leave it blank on continuation rows. Section letters, question numbers and total marks are automatic.'],
    ['Section instructions', 'In column J on the same row, optionally enter directions, a word bank or a passage shared by that section.'],
    ['Question and points', 'Use one row per question, up to 500 characters. Enter 1 to 100 whole points. Use plain values without formulas.'],
    ['mcq', 'Fill in all four options and enter one correct letter, such as B.'],
    ['multiple', 'Fill in all four options. Separate correct letters with commas, such as A,C.'],
    ['boolean', 'Leave options blank. Enter True or False.'],
    ['fill', 'Leave options blank. Write the exact answer, up to 250 characters.'],
    ['short / long', 'Leave options blank. Add an optional model answer or marking guide, up to 3000 characters. Teachers grade these answers manually.'],
    ['Review', 'Uploads append to existing questions. Edit the questions and preview the full test before scheduling.'],
  ])
  styleSheet(guide, [24, 86])
  return book.xlsx.writeBuffer()
}

function readCell(cell) {
  const value = cell.value
  if (value == null) return ''
  if (typeof value !== 'object') return String(value).trim()
  if (value.richText) return value.richText.map((part) => part.text).join('').trim()
  if (value.hyperlink && value.text) return value.text.trim()
  throw new Error('Use plain text or a number in ' + cell.address + '.')
}

function parseRow(values) {
  const [kind, prompt, score, ...rest] = values
  const type = kind.toLowerCase()
  const options = rest.slice(0, 4)
  const answer = rest[4]
  if (!Object.hasOwn(questionLabels, type)) throw new Error('Choose a type from the demo sheet.')
  const question = { type, prompt, points: Number(score) }
  const sectionTitle = values[8]?.trim()
  const instructions = values[9]?.trim()
  if (sectionTitle?.length > 120) throw new Error('Section titles can contain up to 120 characters.')
  if (instructions?.length > 5000) throw new Error('Section instructions can contain up to 5000 characters.')
  if (instructions && !sectionTitle) throw new Error('Add a section title beside the section instructions.')
  if (sectionTitle) question.sectionTitle = sectionTitle
  if (instructions) question.sectionInstructions = instructions
  if (!prompt || prompt.length > 500) throw new Error('Enter a question of 1 to 500 characters.')
  if (!Number.isInteger(question.points) || question.points < 1 || question.points > 100) throw new Error('Enter 1 to 100 whole points.')
  if (type === 'mcq' || type === 'multiple') {
    if (options.some((option) => !option || option.length > 250)) throw new Error('Enter all four options, up to 250 characters each.')
    question.options = options
    const indices = answer.toUpperCase().split(',').map((part) => ['A', 'B', 'C', 'D'].indexOf(part.trim()))
    if (indices.includes(-1) || new Set(indices).size !== indices.length || (type === 'mcq' && indices.length !== 1)) {
      throw new Error(type === 'mcq' ? 'Enter one correct letter from A to D.' : 'Use distinct letters separated by commas, e.g. A,C.')
    }
    if (type === 'mcq') question.correctOption = indices[0]
    else question.correctOptions = indices
  } else {
    if (options.some(Boolean)) throw new Error('Leave options A to D blank for this type.')
    if (type === 'boolean') {
      if (!/^(true|false)$/i.test(answer)) throw new Error('Enter True or False.')
      question.correctOption = answer.toLowerCase() === 'true' ? 0 : 1
    } else if (type === 'fill' || answer) question.answer = answer
    if (type === 'fill' && (!answer || answer.length > 250)) throw new Error('Enter a correct answer of 1 to 250 characters.')
    if (answer.length > 3000) throw new Error('Use at most 3000 characters for the model answer.')
  }
  return question
}

async function workbookRows(buffer) {
  const bytes = new Uint8Array(buffer)
  if (!bytes.length) throw new Error('The selected file is empty. Choose a saved Excel workbook.')
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    throw new Error('This file uses the older Excel format or is encrypted. Open it in Excel and save a copy as .xlsx without a password.')
  }
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('This file is not an Excel workbook. Use Save As or Export to create an .xlsx file.')
  }
  const book = new ExcelJS.Workbook()
  let sheet
  try {
    await book.xlsx.load(bytes, { ignoreNodes: ['dataValidations', 'conditionalFormatting', 'drawing', 'sheetProtection'] })
    sheet = book.worksheets.find((item) => item.name.trim().toLowerCase() === 'questions') ?? book.worksheets[0]
  } catch {
    // Workbook-level formatting and relationships are not needed for question values.
  }
  if (!sheet || !sheet.getRow(1).actualCellCount) {
    const { readQuestionSheet } = await import('./questionSheet.js')
    try {
      return await readQuestionSheet(bytes)
    } catch (cause) {
      if (cause.message.startsWith('Use a plain value')) throw cause
      throw new Error('Cannot read the worksheet. Open the file in Excel and export a fresh .xlsx copy. ' + cause.message, { cause })
    }
  }
  const rows = new Map()
  sheet.eachRow((row, number) => {
    try {
      const values = headers.map((_, index) => readCell(row.getCell(index + 1)))
      if (values.some(Boolean)) rows.set(number, values)
    } catch (error) {
      throw new Error('Row ' + number + ': ' + error.message, { cause: error })
    }
  })
  return rows
}

export async function readQuestions(buffer, remaining = 100) {
  const rows = await workbookRows(buffer)
  const first = rows.get(1)
  if (!first || headers.some((header, i) => (i < 8 || first[i]) && first[i]?.toLowerCase() !== header.toLowerCase())) {
    throw new Error('Keep the column headings in the same order as the demo workbook.')
  }
  const questions = []
  for (const [number, values] of rows) {
    if (number === 1 || !values.some(Boolean)) continue
    try {
      if (questions.length >= remaining) throw new Error('A test can contain up to 100 questions, including existing questions.')
      questions.push(parseRow(values))
    } catch (error) {
      throw new Error('Row ' + number + ': ' + error.message, { cause: error })
    }
  }
  if (!questions.length) throw new Error('Add at least one question to the Questions sheet.')
  if (!questions.some((item) => item.sectionTitle)) {
    questions.forEach((item, index) => {
      if (item.type !== questions[index - 1]?.type) item.sectionTitle = questionLabels[item.type]
    })
  }
  return classTestQuestionsSchema.parse(questions)
}
