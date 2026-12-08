import { LessonDate } from './LessonSummary.jsx'

export default function HomeworkSummary({ assignment, className }) {
  return <div className="min-w-0 space-y-1.5 text-sm wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <h2 className="font-bold">{assignment.title}</h2>
      {assignment.dueDate && <p className="text-xs font-semibold text-primary-dark">Due <LessonDate value={assignment.dueDate} /></p>}
    </div>
    <p className="text-xs text-secondary">{className ? `${className} · ` : ''}{assignment.lessonTitle}</p>
    <p className="text-xs text-secondary">Chapter: {assignment.chapter} · Topic: {assignment.topic}</p>
    {assignment.instructions && <p className="whitespace-pre-wrap">{assignment.instructions}</p>}
  </div>
}
