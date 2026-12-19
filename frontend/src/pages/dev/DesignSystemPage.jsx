import { useRef } from 'react'
import { AlertTriangle, CheckCircle2, FileText, ShieldCheck } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { usePingQuery } from '@/app/store/baseApi'
import { toastAdded } from '@/app/store/uiSlice'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo } from '@/components/shared/Logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { FieldError, Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { staggerRevealOnScroll } from '@/lib/animations/scrollAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'

const swatches = [
  ['Canvas', 'bg-canvas'],
  ['Surface', 'bg-surface'],
  ['Subtle', 'bg-subtle'],
  ['Line', 'bg-line'],
  ['Navy 900', 'bg-navy-900'],
  ['Navy 700', 'bg-navy-700'],
  ['Teal 600', 'bg-teal-600'],
  ['Teal 100', 'bg-teal-100'],
]

function Section({ title, children }) {
  return (
    <section className="space-y-4">
      <h2 className="text-eyebrow !text-muted">{title}</h2>
      {children}
    </section>
  )
}

export default function DesignSystemPage() {
  const dispatch = useDispatch()
  const ping = usePingQuery()
  const swatchRef = useRef(null)

  useGsapContext(swatchRef, () => staggerRevealOnScroll(swatchRef.current, '[data-swatch]'), [])

  return (
    <main className="container-page space-y-14 py-10">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <div className="flex items-center gap-2">
          <Badge tone="brand">Design system</Badge>
          <LanguageSwitcher />
        </div>
      </header>

      <Section title="Type scale">
        <Card>
          <CardContent className="space-y-5">
            <p className="text-display">Display heading</p>
            <p className="text-h1">Heading one</p>
            <p className="text-h2">Heading two</p>
            <p className="text-h3">Heading three</p>
            <p className="text-h4">Heading four</p>
            <p className="measure text-body-lg">
              Body large introduces a section. It is set at a comfortable measure so long
              explanations stay easy to read.
            </p>
            <p className="measure text-body">
              Body text carries most of the interface: descriptions, explanations and list content.
            </p>
            <p className="text-small text-muted">Small text for metadata and helper copy.</p>
            <p className="text-caption text-muted">Caption for the smallest labels.</p>
            <div className="space-y-2 border-t border-line pt-5">
              <p lang="hi" className="text-h2">
                आपके स्वास्थ्य रिकॉर्ड, एक ही जगह।
              </p>
              <p lang="mr" className="text-h2">
                तुमचे आरोग्य रेकॉर्ड, एकाच ठिकाणी.
              </p>
            </div>
          </CardContent>
        </Card>
      </Section>

      <Section title="Colour">
        <div ref={swatchRef} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {swatches.map(([name, cls]) => (
            <div key={name} data-swatch className="space-y-2">
              <div className={`h-16 rounded-md border border-line ${cls}`} />
              <p className="text-small font-semibold text-ink">{name}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Get started</Button>
          <Button variant="dark">Upload document</Button>
          <Button variant="secondary">Cancel</Button>
          <Button variant="ghost">Learn more</Button>
          <Button variant="danger">Revoke access</Button>
          <Button variant="link">Read the policy</Button>
          <Button loading>Processing</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="Status badges">
        <div className="flex flex-wrap gap-2">
          <Badge>AI-extracted</Badge>
          <Badge tone="success">
            <CheckCircle2 aria-hidden="true" /> Confirmed by you
          </Badge>
          <Badge tone="warning">
            <AlertTriangle aria-hidden="true" /> Needs review
          </Badge>
          <Badge tone="conflict">Conflict</Badge>
          <Badge tone="info">Processing</Badge>
          <Badge tone="brand">
            <ShieldCheck aria-hidden="true" /> Shared
          </Badge>
        </div>
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="Form">
          <Card>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="email">Email address</Label>
                <Input id="email" type="email" placeholder="name@example.com" />
              </div>
              <div>
                <Label htmlFor="pw">Password</Label>
                <Input id="pw" type="password" invalid defaultValue="short" />
                <FieldError>Use at least 8 characters.</FieldError>
              </div>
              <Button className="w-full">Continue</Button>
            </CardContent>
          </Card>
        </Section>

        <Section title="Overlays and feedback">
          <Card>
            <CardContent className="flex flex-wrap gap-3">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="secondary">Open dialog</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Revoke access?</DialogTitle>
                    <DialogDescription>
                      The doctor will no longer be able to open these records. This is logged.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button variant="secondary">Cancel</Button>
                    <Button variant="danger">Revoke access</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Button
                variant="secondary"
                onClick={() =>
                  dispatch(
                    toastAdded({
                      title: 'Link copied',
                      description: 'The secure link is in your clipboard.',
                      tone: 'success',
                    }),
                  )
                }
              >
                Show toast
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3">
              <p className="text-small font-semibold text-ink">Mock API connection</p>
              {ping.isLoading && <Skeleton className="h-5 w-48" />}
              {ping.isSuccess && (
                <Badge tone="success">
                  <CheckCircle2 aria-hidden="true" /> {ping.data.service} responded
                </Badge>
              )}
              {ping.isError && <Badge tone="conflict">Request failed</Badge>}
            </CardContent>
          </Card>
        </Section>
      </div>

      <Section title="Clinical data row">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle>Complete Blood Count</CardTitle>
                <CardDescription>Example Diagnostic Centre · 10 Mar 2026 · Page 2</CardDescription>
              </div>
              <FileText className="size-5 text-faint" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-line">
              {[
                ['Hemoglobin', '10.2', 'g/dL', '12 – 16', 'warning'],
                ['WBC count', '7,400', '/µL', '4,000 – 11,000', 'success'],
              ].map(([test, value, unit, range, tone]) => (
                <div
                  key={test}
                  className="grid grid-cols-[1fr_auto] items-center gap-3 py-3.5 sm:grid-cols-[2fr_1fr_1fr_auto]"
                >
                  <p className="font-semibold text-ink">{test}</p>
                  <p className="text-right text-figure sm:text-left">
                    <span className="font-bold text-ink">{value}</span>{' '}
                    <span className="text-muted">{unit}</span>
                  </p>
                  <p className="hidden text-figure text-muted sm:block">Ref {range}</p>
                  <Badge tone={tone} className="justify-self-end">
                    {tone === 'success' ? 'Confirmed by you' : 'Needs review'}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <EmptyState
            title="No documents yet"
            description="Upload a prescription or report to begin."
          />
        </Card>
        <Card>
          <ErrorState onRetry={() => {}} />
        </Card>
      </div>
    </main>
  )
}
