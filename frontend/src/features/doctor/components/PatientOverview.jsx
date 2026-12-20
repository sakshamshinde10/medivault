import { AlertOctagon, ExternalLink, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import {
  AllergyIndicator,
  MedicalCauseSection,
  MedicalDateBadge,
  PrimaryDiagnosisBadge,
  SourceInformationBadge,
} from '@/components/medical/MedicalHighlights'
import { getTermContext } from '@/components/medical/medicalGlossary'
import { ClinicStatusBadge, SourceBadge } from '@/components/shared/ClinicStatus'
import { Card, CardContent } from '@/components/ui/card'
import { formatDate } from '@/lib/date/format'
import { LabTrends } from './LabTrends'

const original = (sessionId, id) => `/doctor/view/${sessionId}?tab=documents&doc=${id}`

export function OriginalLink({ documentId, label }) {
  const { t } = useTranslation('clinic')
  const sessionId = useSelector((state) => state.viewing.session?.id)
  if (!documentId || !sessionId) return null
  return (
    <Link
      to={original(sessionId, documentId)}
      className="inline-flex min-h-8 items-center gap-1 text-small font-semibold text-teal-700 hover:underline"
    >
      <ExternalLink className="size-3.5" aria-hidden="true" />
      {label ?? t('overview.viewOriginal')}
    </Link>
  )
}

function Section({ id, title, note, children }) {
  return (
    <Card>
      <CardContent>
        <h3 id={id} className="text-h4">
          {title}
        </h3>
        {note && <p className="mt-1 text-small text-muted">{note}</p>}
        <div className="mt-3">{children}</div>
      </CardContent>
    </Card>
  )
}

const Empty = ({ children }) => <p className="text-body text-muted">{children}</p>

function Facts({ items, render }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((item, i) => (
        <li
          key={`${item.name}-${i}`}
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5"
        >
          <div className="min-w-0">
            <p className="text-body font-semibold text-navy-900">{item.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-small text-muted">
              {render?.(item)}
              {item.date && <MedicalDateBadge label="Date" date={item.date} />}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SourceInformationBadge
              source={
                item.source === 'confirmed'
                  ? 'patientConfirmed'
                  : item.source === 'patient'
                    ? 'patientReported'
                    : item.source === 'doctor'
                      ? 'doctorEntered'
                      : 'aiExtracted'
              }
            />
            <OriginalLink documentId={item.documentId} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Everything the patient's permission includes, each fact with its source, date and original. */
export function PatientOverview({ overview, shareId }) {
  const { t, i18n } = useTranslation('clinic')
  const lang = i18n.language
  const o = overview
  const profileNote = !o.share.includeProfile ? t('overview.profileNotShared') : null

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-md border border-info-line bg-info-bg p-3 text-small text-info-fg">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('overview.scopeNote')}
      </p>

      <section
        aria-labelledby="allergies-heading"
        className={`rounded-xl border p-5 ${
          o.allergies.length ? 'border-conflict-line bg-conflict-bg' : 'border-line bg-surface'
        }`}
      >
        <h3 id="allergies-heading" className="flex items-center gap-2 text-h4">
          <AlertOctagon className="size-4" aria-hidden="true" />
          {t('overview.allergies')}
        </h3>
        {o.allergies.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <AllergyIndicator allergies={o.allergies.map((a) => a.name)} />
            {o.allergies.map((a) => (
              <span
                key={a.name}
                className="flex items-center gap-2 rounded-full border border-conflict-line bg-surface px-3 py-1 text-small font-semibold text-conflict-fg"
              >
                {a.name}
                <SourceBadge source={a.source} />
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-body text-muted">{profileNote ?? t('overview.noAllergies')}</p>
        )}
      </section>

      {o.conditions?.length > 0 && (() => {
        const primaryCond = o.conditions[0]
        const ctx = getTermContext(primaryCond.name)
        if (!ctx) return null
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <PrimaryDiagnosisBadge diagnosis={primaryCond.name} label="Recorded Condition" />
              {primaryCond.date && <MedicalDateBadge label="Recorded on" date={primaryCond.date} />}
            </div>
            <MedicalCauseSection
              condition={primaryCond.name}
              commonCauses={ctx.commonCauses}
              contributingFactors={ctx.contributingFactors}
              recordFindings={[
                `Your records mention ${primaryCond.name}${primaryCond.date ? ` (dated ${formatDate(primaryCond.date, lang)})` : ''}.`,
              ]}
              missingInfo={[
                'A confirmed underlying cause has not been recorded in the shared documents.',
              ]}
            />
          </div>
        )
      })()}

      {o.patient && (
        <p className="text-small text-muted">
          {[
            o.patient.age != null && t('overview.age', { age: o.patient.age }),
            o.patient.gender &&
              t(`overview.gender.${o.patient.gender}`, { defaultValue: o.patient.gender }),
            o.patient.bloodGroup && t('overview.bloodGroup', { group: o.patient.bloodGroup }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="cond-heading" title={t('overview.conditions')} note={profileNote}>
          {o.conditions.length ? (
            <Facts items={o.conditions} shareId={shareId} lang={lang} />
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )}
        </Section>

        <Section id="meds-heading" title={t('overview.medicines')} note={profileNote}>
          {o.medications.length ? (
            <ul className="divide-y divide-line">
              {o.medications.map((m, i) => (
                <li key={`${m.name}-${i}`} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-body font-semibold text-ink">{m.name}</p>
                    <SourceBadge source={m.source} />
                  </div>
                  {m.doses?.map((d) => (
                    <p
                      key={`${d.documentId}-${d.date}`}
                      className="mt-0.5 flex flex-wrap items-center gap-x-2 text-small text-muted"
                    >
                      <span>
                        {[d.dose, d.frequency].filter(Boolean).join(' · ')}
                        {d.date && ` · ${formatDate(d.date, lang)}`}
                      </span>
                      <OriginalLink documentId={d.documentId} />
                    </p>
                  ))}
                  {m.conflict && (
                    <p className="mt-1 text-small font-semibold text-conflict-fg">
                      {t('overview.conflictNote')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )}
        </Section>

        <Section id="rx-heading" title={t('overview.priorPrescriptions')}>
          {o.priorPrescriptions.length ? (
            <Facts
              items={o.priorPrescriptions.map((p) => ({ ...p, name: p.title, documentId: p.id }))}
              shareId={shareId}
              lang={lang}
              render={(p) => (p.prescriber ? `${p.prescriber} · ` : '')}
            />
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )}
        </Section>

        <Section
          id="issued-heading"
          title={t('overview.issuedByYou')}
          note={t('overview.issuedNote')}
        >
          {o.issuedPrescriptions.length ? (
            <ul className="divide-y divide-line">
              {o.issuedPrescriptions.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link
                    to={`/doctor/prescriptions/${r.id}`}
                    className="min-w-0 hover:text-teal-700"
                  >
                    <span className="block text-body font-semibold">{r.number}</span>
                    <span className="block text-small text-muted">
                      {r.diagnosis || t('prescriptions.noDiagnosis')}
                      {r.signedAt && ` · ${formatDate(r.signedAt, lang)}`}
                    </span>
                  </Link>
                  <ClinicStatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )}
        </Section>

        <Section id="hosp-heading" title={t('overview.hospitalisations')} note={profileNote}>
          {o.hospitalisations.length ? (
            <Facts
              items={o.hospitalisations}
              shareId={shareId}
              lang={lang}
              render={(h) => (h.facility ? `${h.facility} · ` : '')}
            />
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )}
        </Section>

        <Section id="dis-heading" title={t('overview.discharge')}>
          {o.dischargeSummaries.length ? (
            <ul className="divide-y divide-line">
              {o.dischargeSummaries.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-body font-semibold">{d.title}</p>
                    <p className="text-small text-muted">
                      {d.facility} · {formatDate(d.date, lang)}
                    </p>
                  </div>
                  <OriginalLink documentId={d.id} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )}
        </Section>
      </div>

      <LabTrends labs={o.labs} shareId={shareId} />

      <Section
        id="timeline-heading"
        title={t('overview.timeline')}
        note={o.timeline ? null : t('overview.timelineNotShared')}
      >
        {o.timeline ? (
          o.timeline.length ? (
            <ol className="divide-y divide-line">
              {o.timeline.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-body font-semibold">{e.title}</p>
                    <p className="text-small text-muted">
                      {formatDate(e.date, lang)} · {e.facility}
                    </p>
                  </div>
                  <OriginalLink documentId={e.documentId} />
                </li>
              ))}
            </ol>
          ) : (
            <Empty>{t('overview.none')}</Empty>
          )
        ) : null}
        {o.flags?.gaps?.length > 0 && (
          <p className="mt-3 text-small text-warning-fg">
            {t('overview.gaps', { months: o.flags.gaps.join(', ') })}
          </p>
        )}
      </Section>
    </div>
  )
}
