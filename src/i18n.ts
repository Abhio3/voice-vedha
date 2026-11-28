import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './locales/en'
import { hi } from './locales/hi'
import { mr } from './locales/mr'
import { ta } from './locales/ta'
import { te } from './locales/te'

const saved = localStorage.getItem('vv-ui-lang') || 'en'

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ta: { translation: ta },
    hi: { translation: hi },
    mr: { translation: mr },
    te: { translation: te },
  },
  lng: saved,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

function apply(lng: string) {
  localStorage.setItem('vv-ui-lang', lng)
  document.documentElement.lang = lng
}

apply(saved)
i18n.on('languageChanged', apply)

export default i18n
