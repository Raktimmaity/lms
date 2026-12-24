import { Check } from 'lucide-react'
import { Panel } from '../../components/admin/ui.jsx'
import TestSectionHeading from '../../components/common/TestSectionHeading.jsx'
import { questionLabels, sectionLayout } from '../../components/common/classTest.js'

export default function ClassTestPreview({ questions, instructions }) {
  const layout = sectionLayout(questions)
  const points = questions.reduce((sum, item) => sum + Number(item.points), 0)
  return <section aria-label="Question preview" className="space-y-3">
    <Panel className="space-y-2">
      <h3 className="font-bold">{questions.length} {questions.length === 1 ? 'question' : 'questions'} &middot; {points} total points</h3>
      {instructions && <p className="text-sm whitespace-pre-wrap wrap-anywhere">{instructions}</p>}
      <p className="text-xs text-secondary">Answers are visible only in this teacher preview. Use Back to make changes.</p>
    </Panel>
    {questions.map((item, index) => {
      const options = item.type === 'boolean' ? ['True', 'False'] : item.options
      const correct = (item.correctOptions ?? [item.correctOption]).map(Number)
      const entry = layout[index]
      return <div key={index} className="space-y-3">
        {entry?.number === 1 && <TestSectionHeading section={entry.section} />}
        <Panel className="space-y-3">
          <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-primary-dark">
            <span>{questionLabels[item.type]}</span>
            <span>{item.points} {Number(item.points) === 1 ? 'point' : 'points'}</span>
          </div>
          <h3 className="font-bold whitespace-pre-wrap wrap-anywhere">Q{entry?.number ?? index + 1}. {item.prompt}</h3>
          {options ? <ul className="space-y-2">
            {options.map((option, i) => <li key={i} className={'flex items-start gap-2 rounded-xl p-3 text-sm ' +
              (correct.includes(i) ? 'bg-green-100 font-semibold text-green-800' : 'bg-background')}>
              <span>{'ABCD'[i]}.</span><span className="min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere">{option}</span>
              {correct.includes(i) && <><Check size={18} aria-hidden="true" /><span className="sr-only">Correct</span></>}
            </li>)}
          </ul> : <p className="rounded-xl bg-green-100 p-3 text-sm text-green-800 whitespace-pre-wrap wrap-anywhere">
            <strong>{item.type === 'fill' ? 'Correct answer' : 'Model answer'}: </strong>{item.answer || 'Grade manually'}
          </p>}
        </Panel>
      </div>
    })}
  </section>
}
