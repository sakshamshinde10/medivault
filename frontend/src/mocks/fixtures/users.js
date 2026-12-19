/*
 * Mock user store. Registered users persist in localStorage so a refresh (or a later sign-in)
 * still finds them. Passwords are stored in plain text HERE ONLY because this is a browser mock;
 * the real backend hashes them (see README, security model).
 */
const KEY = 'mv:mock-users'

export const demoAccounts = {
  patient: { email: 'demo.patient@medivault.test', password: 'Demo@1234' },
  doctor: { email: 'demo.doctor@medivault.test', password: 'Demo@1234' },
}

const seed = [
  {
    id: 'usr_patient_demo',
    name: 'Asha Patil',
    email: demoAccounts.patient.email,
    password: demoAccounts.patient.password,
    role: 'patient',
  },
  {
    id: 'usr_doctor_demo',
    name: 'Dr. Rohan Kulkarni',
    email: demoAccounts.doctor.email,
    password: demoAccounts.doctor.password,
    role: 'doctor',
    registrationNumber: 'MH-DEMO-0001',
  },
]

const read = () => {
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const write = (users) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(users))
  } catch {
    /* storage unavailable: registrations last until reload */
  }
}

let memory = null
const all = () => {
  if (!memory) memory = [...seed, ...read()]
  return memory
}

export const findUserByEmail = (email) =>
  all().find((u) => u.email.toLowerCase() === email.trim().toLowerCase())

export const findUserById = (id) => all().find((u) => u.id === id)

export function addUser(user) {
  const created = { id: `usr_${Math.random().toString(36).slice(2, 10)}`, ...user }
  all().push(created)
  write(all().filter((u) => !seed.some((s) => s.id === u.id)))
  return created
}

/** Strip the password before anything leaves the "server". */
export const toPublicUser = ({ password: _password, ...user }) => user
