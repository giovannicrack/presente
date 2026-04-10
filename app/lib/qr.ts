import crypto from 'crypto'

const QR_SECRET = process.env.QR_SECRET || 'presente-secret-key'

export function getCurrentWindow(): number {
  return Math.floor(Date.now() / 30000)
}

export function generateToken(window: number): string {
  return crypto.createHmac('sha256', QR_SECRET).update(String(window)).digest('hex')
}

export function validateToken(token: string, window: number): boolean {
  return token === generateToken(window) || token === generateToken(window - 1)
}

export function getShortCode(token: string): string {
  return String(parseInt(token.slice(0, 6), 16) % 1000000).padStart(6, '0')
}

export function getSecondsUntilNextWindow(): number {
  return 30 - (Math.floor(Date.now() / 1000) % 30)
}
