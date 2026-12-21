const KEY = 'mv.logout'

function readSignal() {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let seen = typeof window === 'undefined' ? null : readSignal()

export function notifyLogout() {
  try {
    seen = window.crypto.randomUUID()
    window.localStorage.setItem(KEY, seen)
  } catch {
    // A browser that blocks shared storage still signs out the current tab.
  }
}

export function listenForLogout(onLogout) {
  const check = () => {
    const signal = readSignal()
    if (!signal || signal === seen) return
    seen = signal
    onLogout()
  }
  const onStorage = (event) => {
    if (event.key === KEY) check()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener('pageshow', check)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('pageshow', check)
  }
}
