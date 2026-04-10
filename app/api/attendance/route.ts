import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/lib/session'
import { validateToken } from '@/app/lib/qr'
import { prisma } from '@/app/lib/db'

const COMPANY_LAT = -32.9677
const COMPANY_LON = -60.6550
const MAX_DISTANCE_METERS = 100

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const phi1 = (lat1 * Math.PI) / 180
  const phi2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dlambda = ((lon2 - lon1) * Math.PI) / 180
  const a = Math.sin(dphi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function getTodayArg(): string {
  return new Date(Date.now() - 3 * 3600000).toISOString().split('T')[0]
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || session.role !== 'operario') {
      return NextResponse.json({ success: false, message: 'No autorizado.' }, { status: 401 })
    }

    const body = await request.json()
    const { type, token, window: qrWindow, lat, lon, signature } = body

    if (!type || !token || qrWindow === undefined || !signature) {
      return NextResponse.json({ success: false, message: 'Faltan datos requeridos.' }, { status: 400 })
    }

    // GPS validation only if coordinates were provided
    if (lat !== null && lon !== null && lat !== undefined && lon !== undefined) {
      const distance = haversineDistance(lat, lon, COMPANY_LAT, COMPANY_LON)
      if (distance > MAX_DISTANCE_METERS) {
        return NextResponse.json({
          success: false,
          message: `Estás fuera del rango permitido (${Math.round(distance)}m). Debés estar dentro de ${MAX_DISTANCE_METERS}m de la empresa.`,
        }, { status: 403 })
      }
    }

    if (!validateToken(token, qrWindow)) {
      return NextResponse.json({ success: false, message: 'Código QR inválido o expirado.' }, { status: 400 })
    }

    const today = getTodayArg()
    const now = new Date()

    if (type === 'checkin') {
      const existing = await prisma.attendance.findUnique({
        where: { userId_date: { userId: session.id, date: today } },
      })
      if (existing?.checkIn) {
        return NextResponse.json({ success: false, message: 'Ya registraste tu entrada hoy.' }, { status: 400 })
      }

      const config = await prisma.config.findUnique({ where: { id: 'main' } })
      const [entryHour, entryMin] = (config?.entryTime ?? '09:00').split(':').map(Number)
      const lateMinutes = config?.lateMinutes ?? 10
      const veryLateMinutes = config?.veryLateMinutes ?? 30
      const argNow = new Date(Date.now() - 3 * 3600000)
      const minutesSinceMidnight = argNow.getUTCHours() * 60 + argNow.getUTCMinutes()
      const entryMinutesMidnight = entryHour * 60 + entryMin
      const minutesLate = minutesSinceMidnight - entryMinutesMidnight
      let status: string
      if (minutesLate <= 0) {
        status = 'on_time'
      } else if (minutesLate <= lateMinutes) {
        status = 'tolerable'
      } else if (minutesLate <= veryLateMinutes) {
        status = 'late'
      } else {
        status = 'very_late'
      }

      await prisma.attendance.upsert({
        where: { userId_date: { userId: session.id, date: today } },
        create: { userId: session.id, date: today, checkIn: now, status, signatureIn: signature },
        update: { checkIn: now, status, signatureIn: signature },
      })

      const labelMap: Record<string, string> = {
        on_time: 'a tiempo',
        tolerable: 'con tolerancia',
        late: 'tarde',
        very_late: 'muy tarde',
      }
      const label = labelMap[status] ?? 'registrada'
      return NextResponse.json({
        success: true,
        message: `Entrada registrada ${label} a las ${now.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}.`,
        status,
      })
    }

    if (type === 'checkout') {
      const existing = await prisma.attendance.findUnique({
        where: { userId_date: { userId: session.id, date: today } },
      })
      if (!existing?.checkIn) {
        return NextResponse.json({ success: false, message: 'Primero debés registrar tu entrada.' }, { status: 400 })
      }
      if (existing.checkOut) {
        return NextResponse.json({ success: false, message: 'Ya registraste tu salida hoy.' }, { status: 400 })
      }

      await prisma.attendance.update({
        where: { userId_date: { userId: session.id, date: today } },
        data: { checkOut: now, signatureOut: signature },
      })

      return NextResponse.json({
        success: true,
        message: `Salida registrada a las ${now.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}.`,
      })
    }

    return NextResponse.json({ success: false, message: 'Tipo inválido.' }, { status: 400 })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ success: false, message: 'Error interno del servidor.' }, { status: 500 })
  }
}
