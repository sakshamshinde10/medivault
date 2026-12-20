import { AlertCircle, FileText, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/date/format'
import { documentTypeIcon, documentTypeTone } from '../documentTypes'
import { IconChip } from '@/components/shared/surfaces'
import { displayStatus, formatFileSize } from '../documentStatus'
import { DocStatus } from './DocStatus'
import { useRetryDocumentMutation } from '../documentsApi'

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

/** One uploaded document: name, type, date, size, a plain status and the one thing to do next. */
export function DocumentListItem({ document: doc }) {
  const { t, i18n } = useTranslation('documents')
  const { t: th } = useTranslation('health')
  const [retry, { isLoading: retrying }] = useRetryDocumentMutation()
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
    <Shell
      icon={Icon}
      tone={documentTypeTone[doc.type]}
      action={
        status === 'failed' ? (
          <Button
            variant="secondary"
            size="sm"
            loading={retrying}
            className="col-start-2 justify-self-start sm:col-start-auto"
            onClick={() => retry(doc.id)}
          >
            {t('actions.retry')}
          </Button>
        ) : (
          <Button
            asChild
            variant={action.primary ? 'primary' : 'secondary'}
            size="sm"
            className="col-start-2 justify-self-start sm:col-start-auto"
          >
            <Link to={to} aria-label={`${action.label}: ${doc.title}`}>
              {action.label}
            </Link>
          </Button>
        )
      }
    >
      <span className="min-w-0">
        <span className="block truncate text-h4 text-ink">{doc.title}</span>
        <span className="block truncate text-small text-muted">{meta.join(' · ')}</span>
      </span>
      <DocStatus status={status} className="col-start-2 justify-self-start sm:col-start-auto" />
    </Shell>
  )
}
