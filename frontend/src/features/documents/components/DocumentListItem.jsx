import { useState } from 'react'
import { AlertCircle, FileText, Trash2, X } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'
import { IconChip } from '@/components/shared/surfaces'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDate } from '@/lib/date/format'
import { documentTypeIcon, documentTypeTone } from '../documentTypes'
import { displayStatus, formatFileSize } from '../documentStatus'
import { useDeleteDocumentMutation, useRetryDocumentMutation } from '../documentsApi'
import { DocStatus } from './DocStatus'

const Shell = ({ icon, tone = 'navy', children, action }) => (
  <li className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-subtle/50 sm:grid-cols-[auto_1fr_auto_auto] md:px-6">
    <IconChip icon={icon} tone={tone} className="size-11" />
    {children}
    {action}
  </li>
)

/** A file that is still being sent, or could not be accepted. Replaced by the real document. */
export function UploadingItem({ item, onDismiss }) {
  const { t, i18n } = useTranslation('documents')
  const failed = item.status === 'failed'
  const size = formatFileSize(item.size, i18n.language)
  return (
    <Shell
      icon={failed ? AlertCircle : FileText}
      action={
        failed && (
          <Button
            variant="ghost"
            size="sm"
            className="col-start-2 justify-self-start sm:col-start-auto"
            onClick={onDismiss}
            aria-label={t('list.dismiss', { name: item.name })}
          >
            <X aria-hidden="true" />
            {t('list.remove')}
          </Button>
        )
      }
    >
      <span className="min-w-0">
        <span className="block truncate text-body font-semibold text-ink">{item.name}</span>
        {failed ? (
          <span role="alert" className="block text-small text-conflict-fg">
            {t(item.error.replace('documents:', ''))}
          </span>
        ) : (
          <>
            <span className="block text-small text-muted">
              {t('progress.uploading')} · {size}
            </span>
            <span
              role="progressbar"
              aria-label={item.name}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={item.progress}
              className="mt-1.5 block h-1.5 max-w-xs overflow-hidden rounded-full bg-subtle"
            >
              <span
                className="block h-full rounded-full bg-teal-600 transition-[width] duration-200"
                style={{ width: `${item.progress}%` }}
              />
            </span>
          </>
        )}
      </span>
      {!failed && <span className="sm:col-start-3" />}
    </Shell>
  )
}

/** Confirmation dialog shared by the Documents list and the Review page. */
export function DeleteDocumentDialog({ open, onOpenChange, document: doc, onDeleted }) {
  const dispatch = useDispatch()
  const [removeDoc, { isLoading }] = useDeleteDocumentMutation()

  const handleDelete = async () => {
    if (!doc) return
    try {
      await removeDoc(doc.id).unwrap()
      dispatch(
        toastAdded({
          tone: 'success',
          title: `"${doc.title}" was removed from your records.`,
        }),
      )
      onOpenChange(false)
      onDeleted?.()
    } catch (err) {
      dispatch(
        toastAdded({
          tone: 'error',
          title: err?.data?.message || 'Could not remove this document. Please try again.',
        }),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Remove uploaded document?</DialogTitle>
          <DialogDescription>
            This will remove <strong className="text-ink">{doc?.title}</strong> from your active
            Documents list, Health Timeline, and AI assistant search index.
          </DialogDescription>
        </DialogHeader>
        <p className="text-small text-muted">
          The original file and its search embeddings are deleted from active storage. An audit
          record of this deletion is retained. Doctor-issued prescriptions are not affected.
        </p>
        <DialogFooter>
          <Button variant="secondary" disabled={isLoading} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} onClick={handleDelete}>
            <Trash2 aria-hidden="true" />
            Remove document
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** One uploaded document: name, type, date, size, status, review/view action and safe Remove action. */
export function DocumentListItem({ document: doc }) {
  const { t, i18n } = useTranslation('documents')
  const { t: th } = useTranslation('health')
  const [retry, { isLoading: retrying }] = useRetryDocumentMutation()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const status = displayStatus(doc)
  const Icon = documentTypeIcon[doc.type] ?? FileText
  const to = `/app/documents/${doc.id}`
  const meta = [
    doc.type && th(`eventType.${doc.type}`),
    doc.date && formatDate(doc.date, i18n.language),
    formatFileSize(doc.size, i18n.language),
  ].filter(Boolean)

  const action = {
    processing: { label: t('actions.viewProgress'), to },
    ready: { label: t('actions.review'), to, primary: true },
    confirmed: { label: t('actions.view'), to },
  }[status]

  return (
    <>
      <Shell
        icon={Icon}
        tone={documentTypeTone[doc.type]}
        action={
          <div className="col-start-2 flex items-center gap-2 justify-self-start sm:col-start-auto">
            {status === 'failed' && doc.temporary ? (
              <Button asChild variant="secondary" size="sm">
                <Link to={to}>{t('failed.title')}</Link>
              </Button>
            ) : status === 'failed' ? (
              <Button
                variant="secondary"
                size="sm"
                loading={retrying}
                onClick={() => retry(doc.id)}
              >
                {t('actions.retry')}
              </Button>
            ) : (
              <Button asChild variant={action.primary ? 'primary' : 'secondary'} size="sm">
                <Link to={to} aria-label={`${action.label}: ${doc.title}`}>
                  {action.label}
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-conflict-fg hover:bg-conflict-bg hover:text-conflict-fg"
              aria-label={`Remove ${doc.title}`}
              onClick={() => setConfirmOpen(true)}
              disabled={status === 'processing'}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span className="hidden md:inline">Remove</span>
            </Button>
          </div>
        }
      >
        <span className="min-w-0">
          <span className="block truncate text-h4 text-ink">{doc.title ?? t('failed.title')}</span>
          <span className="block truncate text-small text-muted">
            {doc.temporary && status === 'failed'
              ? t(`failed.reasons.${doc.failureCode}`, {
                  defaultValue: t('failed.reasons.AI_ERROR'),
                })
              : meta.join(' · ')}
          </span>
        </span>
        <DocStatus status={status} className="col-start-2 justify-self-start sm:col-start-auto" />
      </Shell>

      <DeleteDocumentDialog open={confirmOpen} onOpenChange={setConfirmOpen} document={doc} />
    </>
  )
}
