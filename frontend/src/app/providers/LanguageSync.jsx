import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import i18n from './i18n'
import { selectLanguage } from '@/app/store/uiSlice'
import { STORAGE_KEYS } from '@/lib/constants'

/**
 * Redux holds the chosen language; this keeps i18next, <html lang> and storage in step.
 * <html lang> drives the Devanagari typography rules in typography.css.
 */
export function LanguageSync() {
  const language = useSelector(selectLanguage)

  useEffect(() => {
    if (i18n.language !== language) i18n.changeLanguage(language)
    document.documentElement.lang = language
    try {
      window.localStorage.setItem(STORAGE_KEYS.language, language)
    } catch {
      /* preference lasts for this session only */
    }
  }, [language])

  return null
}
