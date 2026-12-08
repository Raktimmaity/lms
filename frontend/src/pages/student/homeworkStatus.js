const dateParts = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
})

export function homeworkToday() {
  const parts = Object.fromEntries(dateParts.formatToParts(new Date()).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function homeworkStatus(assignment, today) {
  if (assignment.submission?.autoSubmitted) return 'Auto submitted'
  if (assignment.submission?.reviewedAt) return 'Checked'
  if (assignment.submission) return 'Submitted'
  return assignment.dueDate && assignment.dueDate < today ? 'Overdue' : 'Pending'
}
