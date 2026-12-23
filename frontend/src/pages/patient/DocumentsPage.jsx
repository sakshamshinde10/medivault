import { useRef, useState } from 'react'
import { FileStack, ScanLine, Upload } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DocumentListItem, UploadingItem } from '@/features/documents/components/DocumentListItem'
import { UploadDropzone } from '@/features/documents/components/UploadDropzone'
import { documentsApi, useGetDocumentsQuery } from '@/features/documents/documentsApi'
import { fileRemoved, selectUploadItems } from '@/features/documents/uploadQueueSlice'
import { useUploader } from '@/features/documents/useUploader'
import { ScanDialog } from '@/features/ocr/ScanDialog'

export default function DocumentsPage() {
  const { t } = useTranslation('documents')
  const dispatch = useDispatch()
  const inputRef = useRef(null)
  const addFiles = useUploader()
  const queue = useSelector(selectUploadItems)
  const [limit, setLimit] = useState(20)
  const [scanning, setScanning] = useState(false)
  const { t: to } = useTranslation('ocr')
  const cached = documentsApi.endpoints.getDocuments.useQueryState({ limit })
  const checking =
    queue.some((item) => item.documentId) || cached.data?.some((doc) => doc.status === 'processing')
  const { data, isLoading, isFetching, isError, refetch } = useGetDocumentsQuery(
    { limit },
    {
      pollingInterval: checking ? 1500 : 0,
    },
  )

  // A file in the queue is replaced by its real document as soon as the list has it.
  const known = new Set(data?.map((d) => d.id))
  const sending = queue.filter((item) => !item.documentId || !known.has(item.documentId))

  const empty = data && data.length === 0 && sending.length === 0

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1">{t('list.heading')}</h1>
          <p className="mt-1 max-w-2xl text-body-lg text-muted">{t('list.subtitle')}</p>
          <p className="mt-2 max-w-2xl text-small text-muted">{t('upload.aiProcessingNotice')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="secondary" onClick={() => setScanning(true)}>
            <ScanLine aria-hidden="true" />
            {to('scan.open')}
          </Button>
          <Button size="lg" onClick={() => inputRef.current?.click()}>
            <Upload aria-hidden="true" />
            {t('upload.button')}
          </Button>
        </div>
      </header>

      <UploadDropzone onFiles={addFiles} inputRef={inputRef} />
      {scanning && <ScanDialog open onOpenChange={setScanning} />}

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
              {data.slice(0, limit).map((doc) => (
                <DocumentListItem key={doc.id} document={doc} />
              ))}
            </ul>
          )}
          {data?.length > limit && limit < 300 && (
            <div className="border-t border-line p-4">
              <Button
                variant="secondary"
                loading={isFetching}
                onClick={() => setLimit(Math.min(300, limit + 20))}
              >
                {t('list.loadMore')}
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
