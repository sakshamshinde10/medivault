/** A small in-process job queue with a concurrency cap. Enough for one API instance. */
export function createJobQueue(concurrency = 2) {
  const waiting = []
  let running = 0
  let idleResolvers = []

  const settle = () => {
    if (running === 0 && waiting.length === 0) {
      idleResolvers.forEach((r) => r())
      idleResolvers = []
    }
  }
  const next = () => {
    while (running < concurrency && waiting.length) {
      const job = waiting.shift()
      running += 1
      Promise.resolve()
        .then(job)
        .catch(() => {}) // jobs handle and record their own failures
        .finally(() => {
          running -= 1
          next()
          settle()
        })
    }
  }
  return {
    add(job) {
      waiting.push(job)
      next()
    },
    /** Resolves when nothing is running or waiting. Used by tests and graceful shutdown. */
    idle: () =>
      running === 0 && waiting.length === 0
        ? Promise.resolve()
        : new Promise((r) => idleResolvers.push(r)),
  }
}
