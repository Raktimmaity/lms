import { useState } from 'react'
import { Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import { useResource } from '../../hooks/useResource.js'

const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dateLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

function formatMonth(month) {
  return monthLabel.format(new Date(`${month}-01T00:00:00Z`))
}

export default function MonthlyCollection({ path }) {
  const [page, setPage] = useState(1)
  const payments = useResource(`${path}/monthly-collection?page=${page}`)
  const data = payments.data

  return <section aria-labelledby="monthly-collection-title" className="space-y-3">
    <Resource resource={payments}>
      {data && <>
        <p className="text-sm font-semibold text-secondary">{formatMonth(data.collectionMonth)}</p>
        {data.items.length ? <div className="org-class-list overflow-x-auto">
          <table aria-label="Payments collected this month" className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-border bg-primary-light text-primary-dark">
              <tr>
                <th scope="col" className="px-3 py-3">Student</th>
                <th scope="col" className="px-3 py-3">Fee month</th>
                <th scope="col" className="px-3 py-3">Paid on</th>
                <th scope="col" className="px-3 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((payment) => <tr key={payment._id}>
                <th scope="row" className="px-3 py-3 font-semibold wrap-anywhere">{payment.studentName ?? 'Student'}</th>
                <td className="px-3 py-3">{formatMonth(payment.billingMonth)}</td>
                <td className="px-3 py-3"><time dateTime={payment.paidAt}>{dateLabel.format(new Date(payment.paidAt))}</time></td>
                <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{rupees.format(payment.amountPaise / 100)}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : <Panel><p className="text-sm text-secondary">No payments recorded this month.</p></Panel>}
      </>}
    </Resource>
    <Pagination list={{ data, page, setPage }} />
  </section>
}
