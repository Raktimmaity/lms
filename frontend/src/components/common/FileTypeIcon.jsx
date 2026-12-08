import { File, FileImage, FileText } from 'lucide-react'

const fileTypes = {
  pdf: { icon: FileText, label: 'PDF', color: 'bg-red-700' },
  jpg: { icon: FileImage, label: 'JPG', color: 'bg-emerald-700' },
  jpeg: { icon: FileImage, label: 'JPEG', color: 'bg-emerald-700' },
  png: { icon: FileImage, label: 'PNG', color: 'bg-emerald-700' },
  webp: { icon: FileImage, label: 'WEBP', color: 'bg-emerald-700' },
  doc: { icon: FileText, label: 'DOC', color: 'bg-blue-700' },
  docx: { icon: FileText, label: 'DOCX', color: 'bg-blue-700' },
}

export default function FileTypeIcon({ file }) {
  const format = (file.format || file.name.split('.').at(-1)).toLowerCase()
  const type = Object.hasOwn(fileTypes, format) ? fileTypes[format] : null
  const Icon = type?.icon ?? File

  return <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-lg text-white ${type?.color ?? 'bg-slate-700'}`}>
    <Icon size={type ? 18 : 20} className={type ? 'self-end' : undefined} />
    {type && <span className="self-start text-[8px] leading-none font-bold">{type.label}</span>}
  </span>
}
