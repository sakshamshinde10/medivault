// Runs the API against a throwaway in-memory MongoDB: no Atlas account or Docker needed.
// Data disappears when you stop it. For quick local trials only.
import { MongoMemoryServer } from 'mongodb-memory-server'
import { randomBytes } from 'node:crypto'

const mongod = await MongoMemoryServer.create()
process.env.MONGODB_URI = mongod.getUri()
process.env.JWT_ACCESS_SECRET ||= randomBytes(48).toString('base64url')
console.log('In-memory MongoDB started. Data is temporary.')

await import('../src/server.js')

const stop = async () => {
  await mongod.stop()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
