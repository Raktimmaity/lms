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

export function testSchedule(test) {
  return `${scheduledTime.format(new Date(test.startsAt))} IST · ${test.durationMinutes} min`
}
