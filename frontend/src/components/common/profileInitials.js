export function profileInitials(name) {
  const parts = name?.trim().split(/\s+/) ?? []
  const firstAndLast = parts.length > 1 ? [parts[0], parts.at(-1)] : parts
  return firstAndLast.map((part) => Array.from(part)[0]).join('').toUpperCase()
}
