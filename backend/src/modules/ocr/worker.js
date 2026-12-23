import mongoose from 'mongoose'
import { OcrJob } from './ocr.model.js'

const RETRYABLE = ['AI_ERROR', 'INVALID_OUTPUT', 'STORAGE_ERROR']

/**
 * Database-backed worker. Jobs are claimed atomically with a short lease that is renewed while the
 * work runs. If the process dies (crash, deploy, dev restart) the renewals stop and the job is
 * claimed again within one lease. Retries back off exponentially and are capped.
 */
export function createOcrWorker({
  run,
  onFailed,
  logger,
  concurrency = 2,
  maxAttempts = 3,
  timeoutMs = 120_000,
  backoffMs = 5000,
  leaseMs = 30_000,
}) {
  let active = 0
  let pumping = null
  let timer = null
  const running = new Set()

  const claim = () => {
    const now = new Date()
    return OcrJob.findOneAndUpdate(
      {
        active: true,
        $or: [
          { status: 'queued', runAfter: mongoose.trusted({ $lte: now }) },
          { status: 'running', leaseUntil: mongoose.trusted({ $lt: now }) },
        ],
      },
      {
        $set: { status: 'running', leaseUntil: new Date(now.getTime() + leaseMs) },
        $inc: { attempts: 1 },
      },
      { sort: { createdAt: 1 }, returnDocument: 'after' },
    )
  }

  const close = (job, set) =>
    OcrJob.updateOne({ _id: job._id, active: true }, { $set: { ...set, leaseUntil: null } })

  async function handle(job) {
    let deadline
    const controller = new AbortController()
    const heartbeat = setInterval(() => {
      OcrJob.updateOne(
        { _id: job._id, active: true, status: 'running' },
        { $set: { leaseUntil: new Date(Date.now() + leaseMs) } },
      ).catch(() => logger?.warn('ocr lease renewal failed'))
    }, leaseMs / 3)
    heartbeat.unref()
    try {
      if (job.attempts > maxAttempts)
        throw Object.assign(new Error(), { code: job.errorCode ?? 'INTERRUPTED' })
      await Promise.race([
        run(job, { signal: controller.signal }),
        new Promise((_, reject) => {
          deadline = setTimeout(() => {
            controller.abort()
            reject(Object.assign(new Error('timeout'), { code: 'AI_ERROR' }))
          }, timeoutMs)
        }),
      ])
      await close(job, { active: false, status: 'done', stage: 'finished', errorCode: null })
    } catch (err) {
      const code = err?.code && typeof err.code === 'string' ? err.code : 'AI_ERROR'
      logger?.warn({ jobId: job._id, code, attempt: job.attempts }, 'ocr job attempt failed')
      if (RETRYABLE.includes(code) && job.attempts < maxAttempts) {
        await close(job, {
          status: 'queued',
          errorCode: code,
          runAfter: new Date(Date.now() + backoffMs * 2 ** (job.attempts - 1)),
        })
      } else {
        await close(job, { active: false, status: 'failed', errorCode: code })
        await onFailed(job, code)
      }
    } finally {
      clearTimeout(deadline)
      clearInterval(heartbeat)
    }
  }

  async function pump() {
    while (active < concurrency) {
      const job = await claim()
      if (!job) return
      active++
      const task = handle(job)
        .catch(() => logger?.warn('ocr job bookkeeping failed'))
        .finally(() => {
          active--
          running.delete(task)
          void kick()
        })
      running.add(task)
    }
  }

  function kick() {
    pumping = (pumping ?? Promise.resolve())
      .then(pump)
      .catch(() => logger?.warn('ocr queue check failed'))
    return pumping
  }

  return {
    kick,
    /** Polls for retries that are due and leases that expired. */
    start(intervalMs = 5000) {
      timer ??= setInterval(kick, intervalMs)
      timer.unref()
      return kick()
    },
    stop() {
      clearInterval(timer)
      timer = null
    },
    async idle() {
      for (;;) {
        await kick()
        if (!running.size) return
        await Promise.all([...running])
      }
    },
  }
}
