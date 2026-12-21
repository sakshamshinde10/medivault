import mongoose from 'mongoose'
import { User } from '../modules/auth/user.model.js'

mongoose.set('strictQuery', true)
// Operators in user input ($where, $ne ...) must never reach a query: Zod validates every input,
// and sanitizeFilter is a second line of defence.
mongoose.set('sanitizeFilter', true)

export async function connectDb(uri, logger, dbName = 'medivault') {
  if (!uri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.')
  mongoose.connection.on('disconnected', () => logger?.warn('MongoDB disconnected'))
  mongoose.connection.on('reconnected', () => logger?.info('MongoDB reconnected'))
  // dbName applies when the URI doesn't name a database, so data never lands in "test".
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, dbName })
  // Build the replacement before removing the old index that allowed only one missing email.
  await User.createIndexes()
  const indexes = await User.collection.indexes()
  if (indexes.some((index) => index.name === 'email_1' && !index.sparse)) {
    try {
      await User.collection.dropIndex('email_1')
    } catch (error) {
      if (error.code !== 27) throw error // another instance may have removed it
    }
  }
  logger?.info('MongoDB connected')
  return mongoose.connection
}

export const disconnectDb = () => mongoose.disconnect()

/** 1 = connected. Used by the readiness probe. */
export const dbReady = () => mongoose.connection.readyState === 1
