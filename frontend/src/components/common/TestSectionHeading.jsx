export default function TestSectionHeading({ section }) {
  const groups = Object.entries(section.markCounts)
  return <div className="border-l-4 border-indigo-600 bg-indigo-50 px-3 py-2.5 text-indigo-950">
    <h3 className="font-bold wrap-anywhere">Section {section.letter}: {section.title}</h3>
    <p className="mt-1 text-sm font-medium text-indigo-800">
      {section.length} {section.length === 1 ? 'question' : 'questions'} &middot;{' '}
      {groups.map(([marks, count]) => `${count} × ${marks}`).join(' + ')} = {section.total} {section.total === 1 ? 'mark' : 'marks'}
    </p>
    {section.instructions && <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{section.instructions}</p>}
  </div>
}
