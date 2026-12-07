const indiaCalendar = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit',
})

export function billingMonth(now = new Date()) {
  const parts = Object.fromEntries(indiaCalendar.formatToParts(now).map(({ type, value }) => [type, value]))
  return `${parts.year}-${parts.month}`
}

export function monthIndex(month) {
  const [year, number] = month.split('-').map(Number)
  return year * 12 + number - 1
}

export function monthKey(index) {
  const year = Math.floor(index / 12)
  return `${year}-${String(index % 12 + 1).padStart(2, '0')}`
}

export function toPaise(rupees) {
  if (rupees < 0.005) return 0
  const [whole, decimals = ''] = String(rupees).split('.')
  const digits = decimals.padEnd(3, '0')
  return Number(whole) * 100 + Number(digits.slice(0, 2)) + Number(digits[2] >= '5')
}

export function isEnrollmentMonth(enrollment, month) {
  return month >= enrollment.firstBillingMonth &&
    (!enrollment.billingEndedBefore || month < enrollment.billingEndedBefore) &&
    !(enrollment.billingGaps ?? []).some(({ from, before }) => month >= from && month < before)
}

export function enrollmentFees(enrollment, paidMonths, currentMonth, includeHistory = false) {
  const amountPaise = toPaise(enrollment.monthlyFee)
  const feeHistory = includeHistory ? [] : undefined
  if (!amountPaise) return { pendingFees: 0, nextFee: null, ...(includeHistory && { feeHistory }) }

  const first = monthIndex(enrollment.firstBillingMonth)
  const current = monthIndex(currentMonth)
  const end = enrollment.billingEndedBefore ? monthIndex(enrollment.billingEndedBefore) : Infinity
  const paid = new Set(paidMonths)
  let pendingMonths = 0
  let oldest

  for (let index = first; index < Math.min(current + Number(includeHistory), end); index++) {
    const month = monthKey(index)
    if (!isEnrollmentMonth(enrollment, month)) continue
    const payable = index < current && !paid.has(month)
    if (payable) {
      oldest ??= index
      pendingMonths++
    }
    feeHistory?.push({
      billingMonth: month,
      dueDate: monthKey(index + 1) + '-01',
      amount: amountPaise / 100,
      status: payable ? 'pending' : paid.has(month) ? 'paid' : 'upcoming',
    })
  }

  const next = oldest ?? Math.max(current, first)
  return {
    ...(includeHistory && { feeHistory }),
    pendingFees: pendingMonths * amountPaise / 100,
    nextFee: next < end ? {
      billingMonth: monthKey(next),
      dueDate: monthKey(next + 1) + '-01',
      amount: amountPaise / 100,
      payable: oldest !== undefined,
    } : null,
  }
}
