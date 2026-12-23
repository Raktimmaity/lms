import { useEffect, useEffectEvent } from 'react'

const calendar = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', month: '2-digit', year: 'numeric',
})

export function useBillingMonthChange(onChange, enabled = true) {
  const notify = useEffectEvent(onChange)
  useEffect(() => {
    if (!enabled) return
    let month = calendar.format(Date.now())
    function checkMonth() {
      const current = calendar.format(Date.now())
      if (month === current) return
      month = current
      notify()
    }

    const timer = window.setInterval(checkMonth, 60_000)
    document.addEventListener('visibilitychange', checkMonth)
    window.addEventListener('pageshow', checkMonth)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', checkMonth)
      window.removeEventListener('pageshow', checkMonth)
    }
  }, [enabled])
}
