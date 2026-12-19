import bcrypt from 'bcryptjs'

export const hashPassword = (plain, cost) => bcrypt.hash(plain, cost)

// A real hash to compare against when the email is unknown, so "no such user" and "wrong
// password" take about the same time and can't be told apart by timing.
let dummy
export async function verifyPassword(plain, hash, cost) {
  dummy ??= await bcrypt.hash('not-a-real-password', cost)
  const ok = await bcrypt.compare(plain, hash ?? dummy)
  return Boolean(hash) && ok
}
