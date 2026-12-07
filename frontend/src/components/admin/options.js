export function pretty(value) {
  if (!value) return ''
  return value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export const optionsFor = (values, empty) => [
  ...(empty ? [{ value: '', label: empty }] : []),
  ...values.map((value) => ({ value, label: pretty(value) })),
]
export const recordsFor = (items = [], empty) => [
  ...(empty ? [{ value: '', label: empty }] : []),
  ...items.map((item) => ({ value: item._id, label: item.name })),
]

