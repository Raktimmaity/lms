export const batchCategories = ['regular', 'special', 'private']

export const batchLabels = { regular: 'Regular', special: 'Special', private: 'Private' }

export const accessLabels = {
  enrolled_only: 'Enrolled students only',
  all_registered: 'All registered students',
  selected_classes: 'Selected classes',
  selected_batches: 'Selected batches',
  selected_students: 'Selected students',
  invite_only: 'Invitation only',
}

export function batchCategory(batch) {
  return batch?.batchType ?? (batch?.type === 'GRAMMAR_SPECIAL' ? 'special' : 'regular')
}

export function batchAccessLabel(batch) {
  if (batch.accessPolicy) return accessLabels[batch.accessPolicy.mode]
  const category = batchCategory(batch)
  if (category === 'special') return batch.studentAccess === 'ORGANIZATION' ? 'All enrolled classes' : accessLabels.selected_classes
  return accessLabels[category === 'private' ? 'invite_only' : 'enrolled_only']
}
