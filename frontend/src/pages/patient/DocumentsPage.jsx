import { useState } from 'react'
import { FileStack } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { UploadDropzone } from '@/features/documents/components/UploadDropzone'
import { UploadQueue } from '@/features/documents/components/UploadQueue'
import { DocumentRow } from '@/features/documents/components/DocumentRow'
import { useGetDocumentsQuery } from '@/features/documents/documentsApi'
import { useUploader } from '@/features/documents/useUploader'
import { cn } from '@/lib/utils/cn'

const FILTERS = ['all', 'prescription', 'bloodReport', 'dischargeSummary']

export default function DocumentsPage() {
  const { t } = useTranslation('documents')
  const { t: th } = useTranslation('health')
  const [filter, setFilter] = useState('all')
  const addFiles = useUploader()
  const { data, isLoading, isError, refetch } = useGetDocumentsQuery(filter)

  const label = (key) => (key === 'all' ? t('filters.all') : th(`eventType.${key}`))

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-h1">{t('list.heading')}</h1>
        <p className="mt-1 max-w-2xl text-body-lg text-muted">{t('list.subtitle')}</p>
      </header>

      <UploadDropzone onFiles={addFiles} />
      <UploadQueue />

      <section aria-labelledby="docs-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="docs-title" className="text-h4">
            {t('list.title')}
          </h2>
          <div role="group" aria-label={t('filters.label')} className="flex flex-wrap gap-1.5">
            {FILTERS.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  'min-h-11 rounded-md border px-3 text-small font-semibold transition-colors md:min-h-9',
                  filter === key
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-line bg-surface text-body hover:bg-subtle',
                )}
              >
                {label(key)}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border border-line bg-surface">
          {isLoading && (
            <div className="space-y-px p-5" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="my-3 h-12 w-full" />
              ))}
            </div>
          )}
          {isError && <ErrorState onRetry={refetch} />}
          {data && data.length === 0 && (
            <EmptyState
              icon={FileStack}
              title={filter === 'all' ? t('list.empty.title') : t('list.emptyFiltered')}
              description={filter === 'all' ? t('list.empty.body') : undefined}
            />
          )}
          {data && data.length > 0 && (
            <ul className="divide-y divide-line">
              {data.map((doc) => (
                <DocumentRow key={doc.id} document={doc} />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
