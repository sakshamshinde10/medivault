import { useEffect, useRef } from 'react'
import { FileStack, Upload } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DocumentListItem, UploadingItem } from '@/features/documents/components/DocumentListItem'
import { SampleDocuments } from '@/features/documents/components/SampleDocuments'
import { PatientPrescriptions } from '@/features/prescriptions/PatientPrescriptions'
import { UploadDropzone } from '@/features/documents/components/UploadDropzone'
import { useGetDocumentsQuery } from '@/features/documents/documentsApi'
import { fileRemoved, selectUploadItems } from '@/features/documents/uploadQueueSlice'
import { useUploader } from '@/features/documents/useUploader'

export default function DocumentsPage() {
  const { t } = useTranslation('documents')
  const dispatch = useDispatch()
  const inputRef = useRef(null)
  const addFiles = useUploader()
  const queue = useSelector(selectUploadItems)
  const { data, isLoading, isError, refetch } = useGetDocumentsQuery('all')

  // A file in the queue is replaced by its real document as soon as the list has it.
  const known = new Set(data?.map((d) => d.id))
  const sending = queue.filter((item) => !item.documentId || !known.has(item.documentId))
  useEffect(() => {
    const ids = new Set(data?.map((d) => d.id))
    for (const item of queue) {
      if (item.documentId && ids.has(item.documentId)) dispatch(fileRemoved(item.id))
    }
  }, [data, queue, dispatch])

  const empty = data && data.length === 0 && sending.length === 0

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1">{t('list.heading')}</h1>
          <p className="mt-1 max-w-2xl text-body-lg text-muted">{t('list.subtitle')}</p>
        </div>
        <Button size="lg" onClick={() => inputRef.current?.click()}>
          <Upload aria-hidden="true" />
          {t('upload.button')}
        </Button>
      </header>

      <div className="space-y-3">
        <UploadDropzone onFiles={addFiles} inputRef={inputRef} />
        <SampleDocuments onFiles={addFiles} />
      </div>

      <section aria-labelledby="docs-title">
        <h2 id="docs-title" className="text-h4">
          {t('list.title')}
        </h2>
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          {isLoading && (
            <div className="space-y-px p-5" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="my-3 h-12 w-full" />
              ))}
            </div>
          )}
          {isError && <ErrorState onRetry={refetch} />}
          {empty && (
            <EmptyState
              icon={FileStack}
              title={t('list.empty.title')}
              description={t('list.empty.body')}
            />
          )}
          {data && !empty && (
            <ul className="divide-y divide-line">
              {sending.map((item) => (
                <UploadingItem
                  key={item.id}
                  item={item}
                  onDismiss={() => dispatch(fileRemoved(item.id))}
                />
              ))}
              {data.map((doc) => (
                <DocumentListItem key={doc.id} document={doc} />
              ))}
            </ul>
          )}
        </div>
      </section>

      <PatientPrescriptions />
    </div>
  )
}
