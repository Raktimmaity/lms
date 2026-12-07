export function pretty(value) {
  if (!value) return ''
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function classTypeLabel(batch, subject = 'English') {
  if (batch.classTypeName) return batch.classTypeName
  if (batch.type === 'GRAMMAR_SPECIAL' && subject.toLowerCase() !== 'english') return 'Special Class'
  return pretty(batch.type)
}

export const optionsFor = (values, empty) => [
  ...(empty ? [{ value: '', label: empty }] : []),
  ...values.map((value) => ({ value, label: pretty(value) })),
]
export const recordsFor = (items = [], empty) => [
  ...(empty ? [{ value: '', label: empty }] : []),
  ...items.map((item) => ({ value: item._id, label: item.name })),
]

