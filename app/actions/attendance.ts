'use server'

import { prisma } from '@/app/lib/db'
import { getSession } from '@/app/lib/session'
import { validateToken } from '@/app/lib/qr'

const COMPANY_LAT = -34.6283
const COMPANY_LON = -58.4632
const MAX_DISTANCE_METERS = 200

function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000
  const phi1 = (lat1 * Math.PI) / 180
  const phi2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dlambda = ((lon2 - lon1) * Math.PI) / 180

  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

function getTodayArg(): string {
  return new Date(Date.now() - 3 * 3600000).toISOString().split('T')[0]
}

type CheckInResult = {
  success: boolean
  message: string
  status?: string
}

export async function checkIn(
  token: string,
  window: number,
  lat: number,
  lon: number
): Promise<CheckInResult> {
  const session = await getSession()
  if (!session || session.role !== 'operario') {
    return { success: false, message: 'No autorizado.' }
  }

  const distance = haversineDistance(lat, lon, COMPANY_LAT, COMPANY_LON)
  if (distance > MAX_DISTANCE_METERS) {
    return {
      success: false,
      message: `Estás fuera del rango permitido (${Math.round(distance)}m de distancia). Debes estar dentro de ${MAX_DISTANCE_METERS}m de la empresa.`,
    }
  }

  if (!validateToken(token, window)) {
    return { success: false, message: 'Código QR inválido o expirado.' }
  }

  const today = getTodayArg()
  const now = new Date()

  const config = await prisma.config.findUnique({ where: { id: 'main' } })
  const entryTime = config?.entryTime ?? '09:00'
  const lateMinutes = config?.lateMinutes ?? 10

  const [entryHour, entryMin] = entryTime.split(':').map(Number)
  const entryDeadlineMs =
    (entryHour * 60 + entryMin + lateMinutes) * 60 * 1000

  const argNow = new Date(Date.now() - 3 * 3600000)
  const minutesSinceMidnight = argNow.getUTCHours() * 60 + argNow.getUTCMinutes()
  const minutesSinceMidnightMs = minutesSinceMidnight * 60 * 1000
  const entryDeadlineMinutes = entryHour * 60 + entryMin + lateMinutes

  const status = minutesSinceMidnight <= entryDeadlineMinutes ? 'on_time' : 'late'

  try {
    const existing = await prisma.attendance.findUnique({
      where: { userId_date: { userId: session.id, date: today } },
    })

    if (existing?.checkIn) {
      return { success: false, message: 'Ya registraste tu entrada hoy.' }
    }

    await prisma.attendance.upsert({
      where: { userId_date: { userId: session.id, date: today } },
      create: {
        userId: session.id,
        date: today,
        checkIn: now,
        status,
      },
      update: {
        checkIn: now,
        status,
      },
    })

    const statusLabel = status === 'on_time' ? 'a tiempo' : 'tarde'
    return {
      success: true,
      message: `Entrada registrada ${statusLabel} a las ${now.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}.`,
      status,
    }
  } catch {
    return { success: false, message: 'Error al registrar la entrada.' }
  }
}

export async function checkOut(
  token: string,
  window: number,
  lat: number,
  lon: number
): Promise<CheckInResult> {
  const session = await getSession()
  if (!session || session.role !== 'operario') {
    return { success: false, message: 'No autorizado.' }
  }

  const distance = haversineDistance(lat, lon, COMPANY_LAT, COMPANY_LON)
  if (distance > MAX_DISTANCE_METERS) {
    return {
      success: false,
      message: `Estás fuera del rango permitido (${Math.round(distance)}m de distancia). Debes estar dentro de ${MAX_DISTANCE_METERS}m de la empresa.`,
    }
  }

  if (!validateToken(token, window)) {
    return { success: false, message: 'Código QR inválido o expirado.' }
  }

  const today = getTodayArg()
  const now = new Date()

  try {
    const existing = await prisma.attendance.findUnique({
      where: { userId_date: { userId: session.id, date: today } },
    })

    if (!existing?.checkIn) {
      return { success: false, message: 'Primero debes registrar tu entrada.' }
    }

    if (existing.checkOut) {
      return { success: false, message: 'Ya registraste tu salida hoy.' }
    }

    await prisma.attendance.update({
      where: { userId_date: { userId: session.id, date: today } },
      data: { checkOut: now },
    })

    return {
      success: true,
      message: `Salida registrada a las ${now.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}.`,
    }
  } catch {
    return { success: false, message: 'Error al registrar la salida.' }
  }
}
