export function homeworkProgress(assignments, roster, submissions) {
  const items = new Map(assignments.map(({ _id, batchId }) => [
    String(_id), { students: roster.get(String(batchId)), submitted: 0 },
  ]))
  // HomeworkSubmission has a unique index on homework and student within an organization.
  for (const { homeworkId, studentId } of submissions) {
    const item = items.get(String(homeworkId))
    if (item?.students?.has(String(studentId))) item.submitted++
  }
  const totals = { pending: 0, completed: 0, unassigned: 0 }
  for (const { students, submitted } of items.values()) {
    if (!students?.size) totals.unassigned++
    else if (submitted === students.size) totals.completed++
    else totals.pending++
  }
  return totals
}
