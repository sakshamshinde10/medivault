import { useEffect, useRef } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, SendHorizontal } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { askSchema } from '@/lib/validation/chat'
import { cn } from '@/lib/utils/cn'
import { useAskAssistantMutation } from '../chatApi'
import { messageAdded, respondingChanged, selectIsResponding, selectMessages } from '../chatSlice'
import { AnswerView } from './AnswerView'

const SUGGESTIONS = ['hemoglobin', 'metformin', 'allergy', 'bloodGroup']

function Message({ message }) {
  const { t } = useTranslation('assistant')
  if (message.role === 'user') {
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] rounded-lg rounded-br-sm bg-navy-900 px-4 py-2.5 text-body text-white">
          {message.text}
        </p>
      </li>
    )
  }
  return (
    <li className="flex">
      <div
        className={cn(
          'max-w-[92%] rounded-lg rounded-bl-sm border px-4 py-3 text-body',
          message.role === 'error'
            ? 'border-conflict-line bg-conflict-bg text-conflict-fg'
            : 'border-line bg-surface text-body',
        )}
      >
        {message.role === 'error' ? t('error') : <AnswerView result={message.result} />}
      </div>
    </li>
  )
}

export function AskPanel() {
  const { t } = useTranslation('assistant')
  const dispatch = useDispatch()
  const messages = useSelector(selectMessages)
  const responding = useSelector(selectIsResponding)
  const [ask] = useAskAssistantMutation()
  const endRef = useRef(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(askSchema), defaultValues: { question: '' } })

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length, responding])

  const send = async (question) => {
    dispatch(messageAdded({ role: 'user', text: question }))
    dispatch(respondingChanged(true))
    try {
      const result = await ask(question).unwrap()
      dispatch(messageAdded({ role: 'assistant', result }))
    } catch {
      dispatch(messageAdded({ role: 'error' }))
    } finally {
      dispatch(respondingChanged(false))
    }
  }

  const questionError = errors.question && t(errors.question.message)

  return (
    <div>
      {messages.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface p-6">
          <p className="text-h4">{t('ask.emptyTitle')}</p>
          <p className="mt-1 text-body text-muted">{t('ask.emptyBody')}</p>
        </div>
      ) : (
        <ol role="log" aria-live="polite" aria-label={t('ask.log')} className="space-y-4">
          {messages.map((m) => (
            <Message key={m.id} message={m} />
          ))}
          {responding && (
            <li className="flex items-center gap-2 text-small text-muted" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t('ask.thinking')}
            </li>
          )}
        </ol>
      )}
      <div ref={endRef} />

      <div className="mt-5">
        <p className="mb-2 text-small font-semibold text-muted">{t('ask.tryTitle')}</p>
        <ul className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((key) => (
            <li key={key}>
              <button
                type="button"
                disabled={responding}
                onClick={() => send(t(`suggestions.${key}`))}
                className="min-h-11 rounded-full border border-line-strong bg-surface px-3.5 text-small font-semibold text-ink transition-colors hover:border-teal-600 hover:bg-teal-50 disabled:opacity-50 md:min-h-9"
              >
                {t(`suggestions.${key}`)}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <form
        noValidate
        onSubmit={handleSubmit(({ question }) => {
          reset()
          send(question)
        })}
        className="mt-4"
      >
        <Label htmlFor="ask-input">{t('ask.label')}</Label>
        <div className="flex gap-2">
          <Input
            id="ask-input"
            autoComplete="off"
            placeholder={t('ask.placeholder')}
            invalid={Boolean(errors.question)}
            aria-describedby={errors.question ? 'ask-error' : undefined}
            {...register('question')}
          />
          <Button type="submit" disabled={responding} aria-label={t('ask.send')}>
            <SendHorizontal aria-hidden="true" />
            <span className="hidden sm:inline">{t('ask.send')}</span>
          </Button>
        </div>
        <FieldError id="ask-error">{questionError}</FieldError>
      </form>
    </div>
  )
}
