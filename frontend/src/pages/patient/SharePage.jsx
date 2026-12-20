import { useState } from 'react'
import { ScrollText, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { AccessLog } from '@/features/sharing/components/AccessLog'
import { CreateShareForm } from '@/features/sharing/components/CreateShareForm'
import { ShareList } from '@/features/sharing/components/ShareList'
import { ShareResult } from '@/features/sharing/components/ShareResult'

export default function SharePage() {
  const { t } = useTranslation('sharing')
  const [tab, setTab] = useState('shares')
  const [created, setCreated] = useState(null)
  const tabs = [
    { id: 'shares', label: t('tabs.shares'), icon: Share2 },
    { id: 'log', label: t('tabs.log'), icon: ScrollText },
  ]

  return (
    <div>
      <header>
        <h1 className="text-h1">{t('heading')}</h1>
        <p className="mt-2 max-w-2xl text-body-lg text-muted">{t('subtitle')}</p>
      </header>

      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[1.05fr_1fr]">
        <div className="space-y-6">
          {created && <ShareResult share={created} onClose={() => setCreated(null)} />}
          <CreateShareForm onCreated={setCreated} />
        </div>
        <div>
          <Tabs tabs={tabs} value={tab} onChange={setTab} label={t('tabs.label')} />
          <TabPanel label={tabs.find((x) => x.id === tab).label}>
            {tab === 'shares' ? <ShareList /> : <AccessLog />}
          </TabPanel>
        </div>
      </div>
    </div>
  )
}
