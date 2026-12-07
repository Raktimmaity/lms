import { BookMarked, BookOpen, BookOpenText, CaseSensitive, PencilLine, Target, TreeDeciduous } from 'lucide-react'

export const categories = {
  LITERATURE: { title: 'Literature', icon: BookOpen, tone: 'blue' },
  GRAMMAR: { title: 'Grammar', icon: CaseSensitive, tone: 'purple' },
  WRITING: { title: 'Writing Skills', icon: PencilLine, tone: 'orange' },
  VOCABULARY: { title: 'Vocabulary', icon: BookMarked, tone: 'green' },
  COMPREHENSION: { title: 'Comprehension', icon: BookOpenText, tone: 'pink' },
  PRACTICE: { title: 'Practice Zone', icon: Target, tone: 'blue' },
  WORD_OF_DAY: { title: 'Word of the Day', icon: TreeDeciduous, tone: 'green' },
}
