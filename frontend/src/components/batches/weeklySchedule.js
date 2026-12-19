export function groupSchedule(slots) {
  const groups = new Map()
  for (const { weekday, startTime, endTime } of slots) {
    const key = startTime + '-' + endTime
    if (!groups.has(key)) groups.set(key, { days: [], startTime, endTime })
    groups.get(key).days.push(weekday)
  }
  return [...groups.values()]
}

export function expandSchedule(groups) {
  return groups.flatMap(({ days, startTime, endTime }) =>
    days.map((weekday) => ({ weekday, startTime, endTime })))
}
