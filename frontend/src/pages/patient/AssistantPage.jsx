import { useState } from 'react'
import { ClipboardList, FileSearch, MessageSquareText, ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { AskPanel } from '@/features/chat/components/AskPanel'
import { ExplainPanel } from '@/features/chat/components/ExplainPanel'
import { VisitSummaryPanel } from '@/features/chat/components/VisitSummaryPanel'

const panels = { ask: AskPanel, explain: ExplainPanel, summary: VisitSummaryPanel }

export default function AssistantPage() {
  const { t } = useTranslation('assistant')
  const [tab, setTab] = useState('ask')
  const Panel = panels[tab]

  const tabs = [
    { id: 'ask', label: t('tabs.ask'), icon: MessageSquareText },
    { id: 'explain', label: t('tabs.explain'), icon: FileSearch },
    { id: 'summary', label: t('tabs.summary'), icon: ClipboardList },
  ]

  return (
    <div className="mx-auto max-w-3xl">
      <header>
        <h1 className="text-h1">{t('heading')}</h1>
        <p className="mt-1 text-body-lg text-muted">{t('subtitle')}</p>
      </header>

      <p
        role="note"
        className="mt-5 flex items-start gap-2 rounded-md border border-line bg-subtle px-4 py-3 text-body text-small"
      >
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
        {t('disclaimer')}
      </p>

      <Tabs tabs={tabs} value={tab} onChange={setTab} label={t('tabs.label')} className="mt-6" />
      <TabPanel label={tabs.find((x) => x.id === tab).label}>
        <Panel />
      </TabPanel>
    </div>
  )
}
