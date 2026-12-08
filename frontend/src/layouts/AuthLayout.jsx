import { BookOpen, GraduationCap } from 'lucide-react'

export default function AuthLayout({ children, showBrand = true }) {
  return (
    <main className={`auth-safe-area relative isolate min-h-dvh ${showBrand
      ? 'flex flex-col items-center sm:justify-center'
      : 'grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(min-content,1fr)_auto_minmax(0,1fr)] justify-items-center'}`}>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -z-10 overflow-hidden bg-linear-to-br from-indigo-brand via-primary to-primary-dark ${showBrand
          ? 'inset-x-0 top-0 h-76 rounded-b-[2.75rem] sm:inset-0 sm:h-auto sm:rounded-none'
          : 'inset-x-0 top-0 h-[62%] rounded-b-[2.75rem]'}`}
      >
        <div className="absolute -top-65 -right-42 size-140 rounded-full bg-white/10 sm:-right-16 sm:size-185" />
        <div className="absolute -top-49 -right-42 size-118 rounded-full border border-white/20 sm:-right-16 sm:size-160" />
        <div className="absolute -bottom-59 -left-42 size-108 rounded-full bg-linear-to-tr from-white/5 to-white/15 sm:-bottom-82 sm:-left-34 sm:size-180" />
        <div className="absolute -bottom-62 -left-29 size-108 rounded-full border border-white/20 sm:-bottom-85 sm:-left-15 sm:size-180" />
      </div>
      {showBrand && <header className="mb-7 text-center text-white sm:mb-9">
        <div aria-hidden="true" className="relative mx-auto mb-4 grid size-16 place-items-center rounded-[1.2rem] bg-surface text-primary-dark shadow-lg shadow-primary-dark/25">
          <BookOpen className="absolute bottom-3 size-6" strokeWidth={1.7} />
          <GraduationCap className="absolute top-2.5 size-8 bg-surface" strokeWidth={1.7} />
        </div>
        <p className="text-3xl font-bold tracking-tight sm:text-4xl">Lexora</p>
        <p className="mt-2 text-sm font-medium tracking-wide">Learn • Practise • Improve</p>
      </header>}
      {children}
    </main>
  )
}
