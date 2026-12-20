import { Check, Languages } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { languageChanged, selectLanguage } from '@/app/store/uiSlice'
import { selectUser } from '@/features/auth/authSlice'
import { useUpdatePreferencesMutation } from '@/features/profile/profileApi'
import { LANGUAGES } from '@/lib/constants'
import { cn } from '@/lib/utils/cn'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function LanguageSwitcher({ className }) {
  const dispatch = useDispatch()
  const { t } = useTranslation()
  const current = useSelector(selectLanguage)
  const user = useSelector(selectUser)
  const [updatePreferences] = useUpdatePreferencesMutation()
  const active = LANGUAGES.find((l) => l.code === current)

  const handleChange = (code) => {
    dispatch(languageChanged(code))
    if (user?.role === 'patient') {
      updatePreferences({ preferredLanguage: code }).catch(() => {
        /* local switch already applied; SettingsPage displays persistent error if needed */
      })
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('language.change')}
        className={cn(
          'inline-flex h-11 items-center gap-2 rounded-md px-3 text-body text-sm font-semibold transition-colors hover:bg-subtle hover:text-ink md:h-10',
          className,
        )}
      >
        <Languages className="size-4" aria-hidden="true" />
        <span lang={current}>{active.nativeLabel}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {LANGUAGES.map((language) => (
          <DropdownMenuItem
            key={language.code}
            lang={language.code}
            onSelect={() => handleChange(language.code)}
          >
            <span className="flex-1">{language.nativeLabel}</span>
            {language.code === current && (
              <Check className="size-4 text-teal-600" aria-hidden="true" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
