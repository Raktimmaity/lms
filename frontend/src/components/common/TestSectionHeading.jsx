export default function TestSectionHeading({ section }) {
  return <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-indigo-950">
    <h3 className="font-bold wrap-anywhere">Section {section.letter}: {section.title} ({section.total} {section.total === 1 ? 'mark' : 'marks'})</h3>
    {section.instructions && <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{section.instructions}</p>}
  </div>
}
