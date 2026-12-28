/**
 * 存成文件的一堂课，双击打开就能听：`lib/share.js` 的入口。文件由宿主端拼好（`host/lecture/share.ts`）。
 * 用的还是上课那块白板。没有后台，不联网，所以不能举手提问；声音用打开这个文件的电脑自带的。
 */
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { createRoot } from 'react-dom/client'

import type { SharedLesson } from '../../model/lecture/types.js'
import { leaveBooks } from '../book/sheets.js'
import { providePictures } from '../lecture/pictures.js'
import { STYLES } from '../lecture/styles.js'
import { Stage } from '../lecture/views/stage.js'
import { useText } from '../lecture/text.js'
import { setLocale } from '../text.js'
import { provideCover } from '../ui/cover.js'
import { provideArt } from '../lecture/experiment/art.js'
import { sharedApi } from './api.js'
import { SHARE_STYLES } from './styles.js'
import { Style } from '../ui/style.js'

function Page({ lesson }: { readonly lesson: SharedLesson }): ReactNode {
  const copy = useText()
  const api = useMemo(() => sharedApi(lesson), [lesson])
  return (
    <main className="dt2-shared">
      <Style css={STYLES + SHARE_STYLES} />
      <div className="dt2-wb-root"><Stage api={api} shared /></div>
      <footer className="dt2-shared-foot">
        <span>{copy.sharedMade}<a href="https://github.com/SenmuuuuW/dsh-Grind" target="_blank" rel="noreferrer noopener">{copy.sharedPlugin}</a></span>
        <span>{copy.sharedArt}</span>
      </footer>
    </main>
  )
}

const dark = matchMedia('(prefers-color-scheme: dark)')
const dress = (): void => { document.body.toggleAttribute('data-ds-dark-theme', dark.matches) }
dress()
dark.addEventListener('change', dress)

const lesson = JSON.parse(document.getElementById('lesson')!.textContent!) as SharedLesson
setLocale(lesson.locale)
providePictures(lesson.pictures)
provideArt(lesson.art ?? {})
leaveBooks()
if (lesson.cover) provideCover(lesson.cover)
createRoot(document.getElementById('app')!).render(<Page lesson={lesson} />)
