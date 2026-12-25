// Indonesian by default; every string carries both languages inline.
export type Lang = 'id' | 'en'
let lang: Lang = 'id'
export const setLang = (l: Lang) => { lang = l; document.documentElement.lang = l }
export const getLang = () => lang
export const t = (id: string, en: string) => lang === 'id' ? id : en
