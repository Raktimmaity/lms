import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import { billingMonth } from './feeCalendar.js'

function monthNumber(field) {
  return { $add: [
    { $multiply: [{ $toInt: { $substrBytes: [field, 0, 4] } }, 12] },
    { $toInt: { $substrBytes: [field, 5, 2] } },
  ] }
}

export async function organizationFeeTotals(organizationId, currentMonth = billingMonth()) {
  const [charges, payments] = await Promise.all([
    Enrollment.aggregate([
      { $match: { organizationId, firstBillingMonth: { $lt: currentMonth }, monthlyFee: { $gt: 0 } } },
      { $set: { billedThrough: { $min: [currentMonth, { $ifNull: ['$billingEndedBefore', currentMonth] }] } } },
      { $set: { skippedMonths: { $sum: { $map: {
        input: { $ifNull: ['$billingGaps', []] },
        as: 'gap',
        in: { $max: [0, { $subtract: [
          monthNumber({ $min: ['$billedThrough', '$$gap.before'] }),
          monthNumber({ $max: ['$firstBillingMonth', '$$gap.from'] }),
        ] }] },
      } } } } },
      { $group: { _id: null, amount: { $sum: { $multiply: [
        { $floor: { $add: [{ $multiply: [{ $toDecimal: '$monthlyFee' }, 100] }, 0.5] } },
        { $max: [0, { $subtract: [
          { $subtract: [monthNumber('$billedThrough'), monthNumber('$firstBillingMonth')] },
          '$skippedMonths',
        ] }] },
      ] } } } },
    ]),
    FeePayment.aggregate([
      { $match: { organizationId } },
      { $group: {
        _id: null,
        settled: { $sum: { $cond: [{ $lt: ['$billingMonth', currentMonth] }, '$amountPaise', 0] } },
        collected: { $sum: { $cond: [{ $eq: ['$collectionMonth', currentMonth] }, '$amountPaise', 0] } },
      } },
    ]),
  ])

  return {
    pendingFees: Math.max(0, Number(charges[0]?.amount ?? 0) - (payments[0]?.settled ?? 0)) / 100,
    monthlyCollection: (payments[0]?.collected ?? 0) / 100,
  }
}
