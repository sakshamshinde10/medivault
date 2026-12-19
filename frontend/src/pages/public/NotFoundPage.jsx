import { Link } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-svh place-items-center">
      <EmptyState
        icon={SearchX}
        title={t('notFound.title')}
        description={t('notFound.body')}
        action={
          <Button asChild variant="dark">
            <Link to="/">{t('notFound.action')}</Link>
          </Button>
        }
      />
    </div>
  )
}
