import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/lib/session'
import { prisma } from '@/app/lib/db'

export async function GET() {
  try {
    const session = await getSession()
    if (!session || session.role !== 'gerente') {
      return NextResponse.json({ success: false, message: 'No autorizado.' }, { status: 401 })
    }

    const config = await prisma.config.findUnique({ where: { id: 'main' } })
    const result = config ?? {
      id: 'main',
      entryTime: '09:00',
      exitTime: '18:00',
      lateMinutes: 10,
      veryLateMinutes: 30,
    }

    return NextResponse.json({ success: true, config: result })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ success: false, message: 'Error interno del servidor.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session || session.role !== 'gerente') {
      return NextResponse.json({ success: false, message: 'No autorizado.' }, { status: 401 })
    }

    const body = await request.json()
    const { entryTime, exitTime, lateMinutes, veryLateMinutes } = body

    const data: {
      entryTime?: string
      exitTime?: string
      lateMinutes?: number
      veryLateMinutes?: number
    } = {}

    if (entryTime !== undefined) data.entryTime = String(entryTime)
    if (exitTime !== undefined) data.exitTime = String(exitTime)
    if (lateMinutes !== undefined) data.lateMinutes = Number(lateMinutes)
    if (veryLateMinutes !== undefined) data.veryLateMinutes = Number(veryLateMinutes)

    const config = await prisma.config.upsert({
      where: { id: 'main' },
      create: {
        id: 'main',
        entryTime: data.entryTime ?? '09:00',
        exitTime: data.exitTime ?? '18:00',
        lateMinutes: data.lateMinutes ?? 10,
        veryLateMinutes: data.veryLateMinutes ?? 30,
      },
      update: data,
    })

    return NextResponse.json({ success: true, config })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ success: false, message: 'Error interno del servidor.' }, { status: 500 })
  }
}
