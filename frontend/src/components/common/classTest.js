export const questionLabels = {
  mcq: 'Multiple choice',
  multiple: 'Multiple answers',
  boolean: 'True or false',
  short: 'Short answer',
  long: 'Long answer',
  fill: 'Fill in the blank',
}

const scheduledTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
})
const scheduleInput = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function testStartInput(startsAt) {
  const parts = Object.fromEntries(scheduleInput.formatToParts(new Date(startsAt)).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export function testSchedule(test, { showZone = true } = {}) {
  return `${scheduledTime.format(new Date(test.startsAt))}${showZone ? ' IST' : ''} · ${test.durationMinutes} min`
}

function sectionLetter(index) {
  let letters = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters
  }
  return letters
}

// A heading on a question starts a section. Later questions share it until the next heading.
export function sectionLayout(questions) {
  if (!questions.some((question) => question?.sectionTitle != null)) return []
  let section
  let count = 0
  return questions.map((question, index) => {
    if (!index || question?.sectionTitle != null) {
      section = {
        letter: sectionLetter(count++), title: question?.sectionTitle || 'Questions',
        instructions: question?.sectionInstructions, total: 0, length: 0, markCounts: {},
      }
    }
    const marks = Number(question?.points) || 0
    section.total += marks
    section.markCounts[marks] = (section.markCounts[marks] ?? 0) + 1
    return { section, number: ++section.length }
  })
}
