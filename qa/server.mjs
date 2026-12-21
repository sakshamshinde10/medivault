import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from '../frontend/node_modules/vite/dist/node/index.js'
import { buildApp, useTestDb } from '../backend/tests/helpers.js'
import { bySeed, fakeExtractor, rxRaw } from '../backend/tests/documents.helpers.js'
import { createLocalStorage } from '../backend/src/lib/storage.js'
import { createEncryptedStorage } from '../backend/src/lib/encryptedStorage.js'

process.env.ENCRYPTION_MASTER_KEY = Buffer.alloc(32, 42).toString('base64')
const port = Number(process.env.MEDIIPASS_QA_PORT ?? 4177)
const dir = await mkdtemp(join(tmpdir(), 'mediipass-qa-'))
const cleanup = await useTestDb()
const app = buildApp({ CORS_ORIGINS: 'http://localhost:' + port }, {
  extractor: fakeExtractor(bySeed({ qa: rxRaw('500 mg') })),
  storage: createEncryptedStorage(createLocalStorage(dir)),
})
const backend = app.listen(0, '127.0.0.1')
await once(backend, 'listening')
process.env.VITE_API_URL = '/api/v1'
const frontend = await createServer({
  root: fileURLToPath(new URL('../frontend', import.meta.url)),
  server: {
    host: 'localhost',
    port,
    strictPort: true,
    proxy: { '/api/v1': 'http://127.0.0.1:' + backend.address().port },
  },
})
await frontend.listen()
async function stop() {
  await frontend.close()
  await new Promise((resolve) => backend.close(resolve))
  await cleanup()
  await rm(dir, { recursive: true, force: true })
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
