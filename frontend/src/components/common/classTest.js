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

export function testSchedule(test) {
  return `${scheduledTime.format(new Date(test.startsAt))} IST · ${test.durationMinutes} min`
}
