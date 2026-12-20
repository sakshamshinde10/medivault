import { useEffect, useRef } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, SendHorizontal, Sparkles } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { askSchema } from '@/lib/validation/chat'
import { useAskAssistantMutation } from '../chatApi'
import { messageAdded, respondingChanged, selectIsResponding, selectMessages } from '../chatSlice'
import { AnswerView } from './AnswerView'

/** Contextual follow-up questions generated dynamically by Gemini from the patient's records. */
function FollowUpChips({ items, onPick, disabled, title }) {
  if (!items?.length) return null
  return (
    <div>
      <p className="mb-2 text-small font-semibold text-muted">{title}</p>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => {
          const text = typeof item === 'string' ? item : null
          if (!text) return null
          return (
            <li key={text}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(text)}
                className="min-h-11 rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-left text-small font-semibold text-ink transition-colors hover:border-teal-600 hover:bg-teal-50 disabled:opacity-50 md:min-h-9"
              >
                {text}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Message({ message, onNavigate }) {
  const { t } = useTranslation('assistant')
  if (message.role === 'user') {
    return (
      <li className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-navy-900 px-4 py-2.5 text-body text-white">
          <span className="sr-only">{t('ask.you')}: </span>
          {message.text}
        </p>
      </li>
    )
  }
  return (
    <li className="flex gap-3">
      <span
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700"
        aria-hidden="true"
      >
        <Sparkles className="size-4" />
      </span>
      <div className="max-w-[44rem] min-w-0 flex-1 pt-1">
        <span className="sr-only">{t('ask.assistant')}: </span>
        {message.role === 'error' ? (
          <p className="text-body text-conflict-fg">{message.text || t('error')}</p>
        ) : (
          <AnswerView result={message.result} onNavigate={onNavigate} />
        )}
      </div>
    </li>
  )
}

export function AskPanel({ onNavigate }) {
  const { t, i18n } = useTranslation('assistant')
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
    // Pass recent actual conversation turns so Gemini resolves follow-ups naturally.
    const history = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-8)
      .map((m) => ({
        role: m.role,
        text: (m.role === 'user' ? m.text : m.result?.data?.answer) ?? '',
      }))
      .filter((m) => m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 1000) }))

    dispatch(messageAdded({ role: 'user', text: question }))
    dispatch(respondingChanged(true))
    try {
      const result = await ask({
        question,
        history,
        language: i18n.language,
      }).unwrap()
      dispatch(messageAdded({ role: 'assistant', result }))
    } catch (err) {
      const message = err?.data?.message || t('error')
      dispatch(messageAdded({ role: 'error', text: message }))
    } finally {
      dispatch(respondingChanged(false))
    }
  }

  const last = messages.at(-1)
  const followUps = !responding && last?.role === 'assistant' ? last.result?.suggestions : null

  const questionError = errors.question && t(errors.question.message)

  return (
    <div>
      {messages.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface p-6">
          <p className="text-h4">{t('ask.emptyTitle')}</p>
          <p className="mt-1 text-body text-muted">{t('ask.emptyBody')}</p>
        </div>
      ) : (
        <ol role="log" aria-live="polite" aria-label={t('ask.log')} className="space-y-6">
          {messages.map((m) => (
            <Message key={m.id} message={m} onNavigate={onNavigate} />
          ))}
          {responding && (
            <li className="flex items-center gap-2 pl-11 text-small text-muted" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t('ask.thinking')}
            </li>
          )}
        </ol>
      )}
      <div ref={endRef} />

      {followUps?.length > 0 && (
        <div className="mt-4 pl-11">
          <FollowUpChips
            items={followUps}
            onPick={send}
            disabled={responding}
            title={t('ask.followTitle')}
          />
        </div>
      )}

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
