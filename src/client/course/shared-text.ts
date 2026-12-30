/** 「分享」和「导入课程」两处的字。只写当下用得上的一句，细的在说明页。 */
import type { Locale } from '../../model/lecture/types.js'

const zh = {
  give: '分享', giveHint: '把这门课存成文件，发给别人学',
  inside: (books: boolean) => `只带课的安排${books ? '和书名' : ''}，不带你的回答和进度。`,
  save: '存成文件', saving: '正在存…', saved: '存好了。对方在主页点「导入课程」就能学。', giveFailed: '没有存成，再点一次。',
  fileName: (title: string) => `${title}（DSH-Grind 课程）.json`,
  take: '导入课程', takeHint: '选别人分享的课程文件，也可以拖进来',
  trouble: { 'not-course': '这不是 DSH-Grind 的课程文件。', newer: '这门课是新版存的，先更新 DSH-Grind。', broken: '文件不完整，让对方重新存一份。' },
  from: '导入的课程',
  level: '你的底子',
  named: (name: string) => `《${name}》`,
  bookHint: '没有也能学',
  put: '放进来', putting: '正在读…', putFailed: '没有读成，再放一次。',
  unused: {
    other: (name: string) => `《${name}》不是同一本，没用上。`,
    unread: (name: string) => `《${name}》还没认字。先在主页放进去认好，再回来。`,
    reading: (name: string) => `《${name}》还在读，等会儿再放。`,
  },
}
const en: typeof zh = {
  give: 'Share', giveHint: 'Save this course as a file for someone else to study',
  inside: (books) => `Only the plan${books ? ' and book titles' : ''}. Your answers and progress stay here.`,
  save: 'Save the file', saving: 'Saving…', saved: 'Saved. They can add it with “Import a course” on the home page.', giveFailed: 'Not saved. Please try again.',
  fileName: (title) => `${title} (DSH-Grind course).json`,
  take: 'Import a course', takeHint: 'Choose a course file someone shared, or drop it here',
  trouble: { 'not-course': 'This is not a DSH-Grind course file.', newer: 'Saved by a newer version. Update DSH-Grind first.', broken: 'The file is incomplete. Ask them to save it again.' },
  from: 'Imported',
  level: 'What you know',
  named: (name) => name,
  bookHint: 'Optional',
  put: 'Add', putting: 'Reading…', putFailed: 'Could not be read. Please try again.',
  unused: {
    other: (name) => `“${name}” is a different book, so it was not used.`,
    unread: (name) => `“${name}” is a scan. Add it on the home page to recognize its text, then come back.`,
    reading: (name) => `“${name}” is still being read. Try again soon.`,
  },
}
export const sharedText = (locale: Locale): typeof zh => (locale === 'zh' ? zh : en)
