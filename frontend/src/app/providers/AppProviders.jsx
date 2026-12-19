import { Provider as ReduxProvider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { store } from '@/app/store'
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary'
import i18n from './i18n'
import { LanguageSync } from './LanguageSync'

export function AppProviders({ children }) {
  return (
    <ReduxProvider store={store}>
      <I18nextProvider i18n={i18n}>
        <LanguageSync />
        <ErrorBoundary>{children}</ErrorBoundary>
      </I18nextProvider>
    </ReduxProvider>
  )
}
