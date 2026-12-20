import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LANGUAGE } from '@/lib/constants'
import { loadLanguage } from '@/app/store/uiSlice'
import enCommon from '@/locales/en/common.json'
import hiCommon from '@/locales/hi/common.json'
import mrCommon from '@/locales/mr/common.json'
import enHealth from '@/locales/en/health.json'
import hiHealth from '@/locales/hi/health.json'
import mrHealth from '@/locales/mr/health.json'
import enAuth from '@/locales/en/auth.json'
import hiAuth from '@/locales/hi/auth.json'
import mrAuth from '@/locales/mr/auth.json'
import enPatient from '@/locales/en/patient.json'
import hiPatient from '@/locales/hi/patient.json'
import mrPatient from '@/locales/mr/patient.json'
import enDocuments from '@/locales/en/documents.json'
import hiDocuments from '@/locales/hi/documents.json'
import mrDocuments from '@/locales/mr/documents.json'
import enTimeline from '@/locales/en/timeline.json'
import hiTimeline from '@/locales/hi/timeline.json'
import mrTimeline from '@/locales/mr/timeline.json'
import enPassport from '@/locales/en/passport.json'
import hiPassport from '@/locales/hi/passport.json'
import mrPassport from '@/locales/mr/passport.json'
import enAssistant from '@/locales/en/assistant.json'
import hiAssistant from '@/locales/hi/assistant.json'
import mrAssistant from '@/locales/mr/assistant.json'
import enSharing from '@/locales/en/sharing.json'
import enDoctor from '@/locales/en/doctor.json'
import hiSharing from '@/locales/hi/sharing.json'
import hiDoctor from '@/locales/hi/doctor.json'
import mrSharing from '@/locales/mr/sharing.json'
import mrDoctor from '@/locales/mr/doctor.json'
import enClinic from '@/locales/en/clinic.json'
import hiClinic from '@/locales/hi/clinic.json'
import mrClinic from '@/locales/mr/clinic.json'
import enSettings from '@/locales/en/settings.json'
import enProfile from '@/locales/en/profile.json'
import hiSettings from '@/locales/hi/settings.json'
import hiProfile from '@/locales/hi/profile.json'
import mrSettings from '@/locales/mr/settings.json'
import mrProfile from '@/locales/mr/profile.json'
import enPublic from '@/locales/en/public.json'
import hiPublic from '@/locales/hi/public.json'
import mrPublic from '@/locales/mr/public.json'

i18n.use(initReactI18next).init({
  resources: {
    en: {
      common: enCommon,
      health: enHealth,
      public: enPublic,
      auth: enAuth,
      patient: enPatient,
      documents: enDocuments,
      timeline: enTimeline,
      passport: enPassport,
      assistant: enAssistant,
      sharing: enSharing,
      doctor: enDoctor,
      clinic: enClinic,
      settings: enSettings,
      profile: enProfile,
    },
    hi: {
      common: hiCommon,
      health: hiHealth,
      public: hiPublic,
      auth: hiAuth,
      patient: hiPatient,
      documents: hiDocuments,
      timeline: hiTimeline,
      passport: hiPassport,
      assistant: hiAssistant,
      sharing: hiSharing,
      doctor: hiDoctor,
      clinic: hiClinic,
      settings: hiSettings,
      profile: hiProfile,
    },
    mr: {
      common: mrCommon,
      health: mrHealth,
      public: mrPublic,
      auth: mrAuth,
      patient: mrPatient,
      documents: mrDocuments,
      timeline: mrTimeline,
      passport: mrPassport,
      assistant: mrAssistant,
      sharing: mrSharing,
      doctor: mrDoctor,
      clinic: mrClinic,
      settings: mrSettings,
      profile: mrProfile,
    },
  },
  lng: loadLanguage(),
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: 'common',
  ns: [
    'common',
    'health',
    'public',
    'auth',
    'patient',
    'documents',
    'timeline',
    'passport',
    'assistant',
  ],
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
