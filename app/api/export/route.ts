import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/app/lib/db'
import { getSession } from '@/app/lib/session'
import { generateExcel, formatStatus, formatDateTime } from '@/app/lib/excel'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'gerente') {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const userId = searchParams.get('userId')
  const startDate = searchParams.get('startDate')
  const endDate = searchParams.get('endDate')

  const attendances = await prisma.attendance.findMany({
    where: {
      ...(userId ? { userId } : {}),
      ...(startDate || endDate
        ? {
            date: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
    },
    include: { user: true },
    orderBy: [{ date: 'desc' }, { user: { name: 'asc' } }],
  })

  const rows = attendances.map((a) => ({
    Nombre: a.user.name,
    Usuario: a.user.username,
    Fecha: a.date,
    Entrada: formatDateTime(a.checkIn),
    Salida: formatDateTime(a.checkOut),
    Estado: formatStatus(a.status),
  }))

  const buffer = generateExcel(rows)
  const uint8 = new Uint8Array(buffer)

  const filename = `asistencias_${new Date().toISOString().split('T')[0]}.xlsx`

  return new NextResponse(uint8, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
