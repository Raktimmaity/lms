export function webPushConfig() {
  const { WEB_PUSH_SUBJECT: subject, WEB_PUSH_PUBLIC_KEY: publicKey, WEB_PUSH_PRIVATE_KEY: privateKey } = process.env
  return subject && publicKey && privateKey ? { subject, publicKey, privateKey } : null
}

export function isPushEndpoint(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    return false
  }
  const host = url.hostname
  return url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash &&
    (host === 'fcm.googleapis.com' || host.endsWith('.push.services.mozilla.com') ||
      host.endsWith('.push.apple.com') || host.endsWith('.notify.windows.com'))
}
