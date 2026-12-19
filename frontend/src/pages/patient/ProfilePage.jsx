import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import { selectLanguage } from '@/app/store/uiSlice'
import { ProfileForm } from '@/features/profile/components/ProfileForm'
import { useGetProfileQuery } from '@/features/profile/profileApi'
import { toFormValues } from '@/features/profile/profileForm'

/** First sign-in: a required setup. Afterwards the same form edits the profile from Settings. */
export default function ProfilePage() {
  const { t } = useTranslation('profile')
  const navigate = useNavigate()
  const user = useSelector(selectUser)
  const language = useSelector(selectLanguage)
  const { data: profile, isLoading, isError, refetch } = useGetProfileQuery()
  const onboarding = !isLoading && !isError && !profile

  return (
    <div className="mx-auto max-w-3xl">
      <header>
        <h1 className="text-h1">{onboarding ? t('onboarding.heading') : t('heading')}</h1>
        <p className="mt-1 max-w-2xl text-body-lg text-muted">
          {onboarding ? t('onboarding.subtitle', { name: user?.name }) : t('subtitle')}
        </p>
      </header>
      <div className="mt-8">
        {isLoading && <Skeleton className="h-96 w-full" aria-busy="true" />}
        {isError && (
          <div className="rounded-lg border border-line bg-surface">
            <ErrorState onRetry={refetch} />
          </div>
        )}
        {!isLoading && !isError && (
          <ProfileForm
            initialValues={toFormValues(profile, { name: user?.name, language })}
            onSaved={() => navigate(onboarding ? '/app' : '/app/settings')}
          />
        )}
      </div>
    </div>
  )
}
