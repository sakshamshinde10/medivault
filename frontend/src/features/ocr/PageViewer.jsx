import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { usePageImage } from './usePageImage'

/** The original page with zoom, page turning and the region behind the selected value. */
export function PageViewer({ documentId, pageCount, page, onPage, box }) {
  const { t } = useTranslation('ocr')
  const [zoom, setZoom] = useState(1)
  const { url, failed } = usePageImage(documentId, page)
  const mark = useRef(null)

  useEffect(() => {
    mark.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [box, url])

  return (
    <section
      aria-label={t('viewer.title')}
      className="overflow-hidden rounded-xl border border-line bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h2 className="text-h4">{t('viewer.title')}</h2>
        <div className="flex items-center gap-1">
          {pageCount > 1 && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('viewer.previous')}
                disabled={page <= 1}
                onClick={() => onPage(page - 1)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span className="text-small text-muted">
                {t('viewer.page', { page, total: pageCount })}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('viewer.next')}
                disabled={page >= pageCount}
                onClick={() => onPage(page + 1)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('viewer.zoomOut')}
            disabled={zoom <= 1}
            onClick={() => setZoom((z) => z - 0.5)}
          >
            <ZoomOut aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('viewer.zoomIn')}
            disabled={zoom >= 4}
            onClick={() => setZoom((z) => z + 0.5)}
          >
            <ZoomIn aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label={t('viewer.title')}
        className="max-h-[70svh] overflow-auto bg-subtle"
      >
        {failed && <p className="p-4 text-small text-conflict-fg">{t('viewer.failed')}</p>}
        {!failed && !url && <Skeleton className="h-96 w-full" />}
        {url && (
          <div className="relative" style={{ width: `${zoom * 100}%` }}>
            <img src={url} alt={t('viewer.alt', { page })} className="block w-full" />
            {box && (
              <span
                ref={mark}
                aria-hidden="true"
                className="pointer-events-none absolute rounded-sm border-2 border-teal-600 bg-teal-500/20"
                style={{
                  left: `${box[0] * 100}%`,
                  top: `${box[1] * 100}%`,
                  width: `${box[2] * 100}%`,
                  height: `${box[3] * 100}%`,
                }}
              />
            )}
          </div>
        )}
      </div>
    </section>
  )
}
