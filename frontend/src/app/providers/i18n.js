import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LANGUAGE } from '@/lib/constants'
import { loadLanguage } from '@/app/store/uiSlice'
import enCommon from '@/locales/en/common.json'

const localeFiles = import.meta.glob(
  ['../../locales/*/*.json', '!../../locales/en/common.json'],
  { import: 'default' },
)

i18n.use({
  type: 'backend',
  read(language, namespace, done) {
    const load = localeFiles[`../../locales/${language}/${namespace}.json`]
    if (!load) return done(null, {})
    void load().then((messages) => done(null, messages), (error) => done(error, false))
  },
}).use(initReactI18next).init({
  resources: { en: { common: enCommon } },
  partialBundledLanguages: true,
  lng: loadLanguage(),
  supportedLngs: ['en', 'hi', 'mr'],
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: 'common',
  ns: ['common'],
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
