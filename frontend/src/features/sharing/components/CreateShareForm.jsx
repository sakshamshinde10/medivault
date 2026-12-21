import { useReducer, useState } from 'react'
import { Link2 } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, RequiredMark } from '@/components/ui/input'
import { useGetDocumentsQuery } from '@/features/documents/documentsApi'
import { formatDate } from '@/lib/date/format'
import { createShareSchema } from '@/lib/validation/sharing'
import { useCreateShareMutation } from '../sharingApi'
import draftReducer, {
  customExpiryChanged,
  documentToggled,
  expiryPresetChanged,
  includeTimelineChanged,
  includeProfileChanged,
  purposeChanged,
  selectShareDraft,
  shareDraftReset,
} from '../shareDraftSlice'

const PRESETS = [
  { id: '1h', hours: 1 },
  { id: '24h', hours: 24 },
  { id: '7d', hours: 168 },
  { id: 'custom', hours: null },
]

const checkbox =
  'mt-0.5 size-5 shrink-0 rounded-sm border-line-strong accent-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/20'

export function CreateShareForm({ onCreated, qr, onDecline }) {
  const { t, i18n } = useTranslation('sharing')
  const manualDispatch = useDispatch()
  const manualDraft = useSelector(selectShareDraft)
  const [qrDraft, qrDispatch] = useReducer(draftReducer, {
    ...draftReducer(undefined, shareDraftReset()),
    includeProfile: false,
    includeTimeline: false,
    expiryPreset: '1h',
  })
  const dispatch = qr ? qrDispatch : manualDispatch
  const draft = qr ? qrDraft : manualDraft
  const { data: documents = [], isLoading } = useGetDocumentsQuery('all')
  const [create, { isLoading: creating, isError, error }] = useCreateShareMutation()
  const [errors, setErrors] = useState({})
  const shareable = documents.filter((d) => !['processing', 'failed'].includes(d.status))

  const hours =
    draft.expiryPreset === 'custom'
      ? Number(draft.customExpiryHours)
      : PRESETS.find((p) => p.id === draft.expiryPreset).hours

  const submit = async (event) => {
    event.preventDefault()
    const parsed = createShareSchema.safeParse({
      documentIds: draft.selectedDocumentIds,
      expiresInHours: hours,
    })
    if (!parsed.success) {
      const next = {}
      for (const issue of parsed.error.issues) next[issue.path[0]] = issue.message
      setErrors(next)
      return
    }
    setErrors({})
    try {
      const share = await create({
        token: qr?.token,
        documentIds: draft.selectedDocumentIds,
        includeTimeline: draft.includeTimeline,
        includeProfile: draft.includeProfile,
        purpose: draft.purpose.trim(),
        expiresInHours: hours,
      }).unwrap()
      dispatch(shareDraftReset())
      onCreated(share)
    } catch {
      /* isError renders the message */
    }
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      className="rounded-lg border border-line bg-surface p-5 md:p-6"
    >
      <h2 className="text-h3">
        {qr ? t('qr.review', { name: qr.doctorName }) : t('create.title')}
      </h2>
      <p className="mt-1 text-body text-muted">{t(qr ? 'qr.intro' : 'create.intro')}</p>

      <fieldset className="mt-5">
        <legend className="text-small font-semibold text-ink">
          {t('create.documents')}
          <RequiredMark />
          <span className="sr-only"> {t('validation.documents')}</span>
        </legend>
        {isLoading && <p className="mt-2 text-small text-muted">{t('create.loading')}</p>}
        {!isLoading && shareable.length === 0 && (
          <p className="mt-2 text-body text-muted">{t('create.noDocuments')}</p>
        )}
        <ul className="mt-2 divide-y divide-line rounded-md border border-line">
          {shareable.map((d) => (
            <li key={d.id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 px-4 py-3 hover:bg-subtle">
                <input
                  type="checkbox"
                  className={checkbox}
                  checked={draft.selectedDocumentIds.includes(d.id)}
                  onChange={() => dispatch(documentToggled(d.id))}
                  aria-describedby={errors.documentIds ? 'share-docs-error' : undefined}
                />
                <span className="min-w-0">
                  <span className="block text-body font-semibold text-ink">{d.title}</span>
                  <span className="block text-small text-muted">
                    {d.facility} · {formatDate(d.date, i18n.language)}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <FieldError id="share-docs-error">{errors.documentIds && t(errors.documentIds)}</FieldError>
      </fieldset>

      <div className="mt-5 max-w-xl">
        <Label htmlFor="share-purpose">
          {t('create.purpose')}
          <span className="ml-1.5 font-normal text-muted">({t('create.optional')})</span>
        </Label>
        <Input
          id="share-purpose"
          maxLength={120}
          placeholder={t('create.purposePlaceholder')}
          value={draft.purpose}
          onChange={(e) => dispatch(purposeChanged(e.target.value))}
        />
      </div>

      <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className={checkbox}
          checked={draft.includeProfile}
          onChange={(e) => dispatch(includeProfileChanged(e.target.checked))}
        />
        <span>
          <span className="block text-body font-semibold text-ink">{t('create.profile')}</span>
          <span className="block text-small text-muted">{t('create.profileHint')}</span>
        </span>
      </label>

      <label className="mt-2 flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className={checkbox}
          checked={draft.includeTimeline}
          onChange={(e) => dispatch(includeTimelineChanged(e.target.checked))}
        />
        <span>
          <span className="block text-body font-semibold text-ink">{t('create.timeline')}</span>
          <span className="block text-small text-muted">{t('create.timelineHint')}</span>
        </span>
      </label>

      <fieldset className="mt-5">
        <legend className="text-small font-semibold text-ink">
          {t('create.expiry')}
          <RequiredMark />
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <label
              key={p.id}
              className="flex min-h-11 cursor-pointer items-center rounded-md border border-line-strong bg-surface px-4 text-small font-semibold text-ink has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-teal-600/20 md:min-h-10"
            >
              <input
                type="radio"
                required
                name="expiry"
                className="sr-only"
                checked={draft.expiryPreset === p.id}
                onChange={() => dispatch(expiryPresetChanged(p.id))}
              />
              {t(`create.presets.${p.id}`)}
            </label>
          ))}
        </div>
        {draft.expiryPreset === 'custom' && (
          <div className="mt-3 max-w-48">
            <Label htmlFor="share-hours" required>
              {t('create.customHours')}
            </Label>
            <Input
              id="share-hours"
              required
              type="number"
              inputMode="numeric"
              min={1}
              max={720}
              value={draft.customExpiryHours}
              invalid={Boolean(errors.expiresInHours)}
              onChange={(e) => dispatch(customExpiryChanged(e.target.value))}
            />
            <FieldError>{errors.expiresInHours && t(errors.expiresInHours)}</FieldError>
          </div>
        )}
      </fieldset>

      {isError && (
        <p role="alert" className="mt-4 text-body text-conflict-fg">
          {qr
            ? t('clinic:scan.errors.' + error?.data?.code, { defaultValue: t('qr.error') })
            : t('create.error')}
        </p>
      )}
      <Button
        type="submit"
        className="mt-6 h-auto max-w-full py-3 whitespace-normal"
        loading={creating}
      >
        <Link2 aria-hidden="true" />
        {qr ? t('qr.confirm', { name: qr.doctorName }) : t('create.submit')}
      </Button>
      {qr ? (
        <Button
          className="mt-3"
          type="button"
          variant="secondary"
          disabled={creating}
          onClick={onDecline}
        >
          {t('qr.decline')}
        </Button>
      ) : (
        <p className="mt-3 text-caption text-muted">{t('create.note')}</p>
      )}
    </form>
  )
}
