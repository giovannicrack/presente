import { NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { getCurrentWindow, generateToken, getSecondsUntilNextWindow, getShortCode } from '@/app/lib/qr'

export async function GET() {
  const currentWindow = getCurrentWindow()
  const token = generateToken(currentWindow)
  const shortCode = getShortCode(token)
  const expiresIn = getSecondsUntilNextWindow()

  const payload = JSON.stringify({ token, window: currentWindow })

  const qrBase64 = await QRCode.toDataURL(payload, {
    width: 400,
    margin: 2,
    color: {
      dark: '#064e3b',
      light: '#ffffff',
    },
  })

  return NextResponse.json({
    qr: qrBase64,
    token,
    window: currentWindow,
    expiresIn,
    shortCode,
  })
}
