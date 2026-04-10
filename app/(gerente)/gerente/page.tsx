import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getSession } from '@/app/lib/session'
import { prisma } from '@/app/lib/db'
import { logout } from '@/app/actions/auth'
import { formatDateTime } from '@/app/lib/excel'
import ConfigForm from './ConfigForm'

function getTodayArg(): string {
  return new Date(Date.now() - 3 * 3600000).toISOString().split('T')[0]
}

type SearchParams = Promise<{ userId?: string; startDate?: string; endDate?: string }>

export default async function GerentePage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const session = await getSession()
  if (!session || session.role !== 'gerente') {
    redirect('/login')
  }

  const params = await searchParams
  const { userId, startDate, endDate } = params

  const today = getTodayArg()

  const config = await prisma.config.findUnique({ where: { id: 'main' } }) ?? {
    id: 'main',
    entryTime: '09:00',
    exitTime: '18:00',
    lateMinutes: 10,
    veryLateMinutes: 30,
  }

  const allUsers = await prisma.user.findMany({
    where: { role: 'operario', active: true },
    orderBy: { name: 'asc' },
  })

  const todayAttendances = await prisma.attendance.findMany({
    where: { date: today },
    include: { user: true },
  })

  const todayStats = {
    onTime: todayAttendances.filter((a) => a.status === 'on_time').length,
    tolerable: todayAttendances.filter((a) => a.status === 'tolerable').length,
    late: todayAttendances.filter((a) => a.status === 'late').length,
    veryLate: todayAttendances.filter((a) => a.status === 'very_late').length,
    absent: allUsers.length - todayAttendances.filter((a) => a.checkIn !== null).length,
  }

  const attendances = await prisma.attendance.findMany({
    where: {
      user: { role: 'operario' },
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
    take: 200,
  })

  const exportParams = new URLSearchParams()
  if (userId) exportParams.set('userId', userId)
  if (startDate) exportParams.set('startDate', startDate)
  if (endDate) exportParams.set('endDate', endDate)

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-emerald-700 text-white px-6 py-4 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Presente</h1>
            <p className="text-emerald-200 text-sm">Panel del Gerente</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-emerald-100">Bienvenido, {session.name}</span>
            <Link
              href="/gerente/qr"
              className="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Mostrar QR
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-5 gap-4 mb-8">
          <div className="bg-white rounded-xl shadow-sm p-6 border-l-4 border-emerald-500">
            <p className="text-sm text-gray-500 font-medium">A tiempo hoy</p>
            <p className="text-3xl font-bold text-emerald-600 mt-1">{todayStats.onTime}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm p-6 border-l-4 border-yellow-400">
            <p className="text-sm text-gray-500 font-medium">Tolerables hoy</p>
            <p className="text-3xl font-bold text-yellow-500 mt-1">{todayStats.tolerable}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm p-6 border-l-4 border-orange-500">
            <p className="text-sm text-gray-500 font-medium">Tardanzas hoy</p>
            <p className="text-3xl font-bold text-orange-600 mt-1">{todayStats.late}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm p-6 border-l-4 border-red-500">
            <p className="text-sm text-gray-500 font-medium">Muy tarde hoy</p>
            <p className="text-3xl font-bold text-red-600 mt-1">{todayStats.veryLate}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm p-6 border-l-4 border-gray-400">
            <p className="text-sm text-gray-500 font-medium">Ausentes hoy</p>
            <p className="text-3xl font-bold text-gray-500 mt-1">{todayStats.absent}</p>
          </div>
        </div>

        <ConfigForm
          initial={{
            entryTime: config.entryTime,
            exitTime: config.exitTime,
            lateMinutes: config.lateMinutes,
            veryLateMinutes: config.veryLateMinutes,
          }}
        />

        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Filtrar Registros</h2>
          <form method="GET" className="flex flex-wrap gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Empleado</label>
              <select
                name="userId"
                defaultValue={userId ?? ''}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Todos</option>
                {allUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Desde</label>
              <input
                type="date"
                name="startDate"
                defaultValue={startDate ?? ''}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hasta</label>
              <input
                type="date"
                name="endDate"
                defaultValue={endDate ?? ''}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Filtrar
            </button>
            <Link
              href="/gerente"
              className="text-gray-500 hover:text-gray-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors border border-gray-300"
            >
              Limpiar
            </Link>
            <a
              href={`/api/export?${exportParams.toString()}`}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Exportar Excel
            </a>
          </form>
        </div>

        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              Registros de Asistencia
              <span className="ml-2 text-sm text-gray-500 font-normal">({attendances.length} registros)</span>
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Empleado</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Entrada</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Salida</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {attendances.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-400">
                      No hay registros para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  attendances.map((a) => (
                    <tr key={a.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-gray-900">{a.user.name}</p>
                          <p className="text-gray-400 text-xs">{a.user.username}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-700">{a.date}</td>
                      <td className="px-6 py-4 text-gray-700">
                        {a.checkIn ? formatDateTime(a.checkIn) : '-'}
                      </td>
                      <td className="px-6 py-4 text-gray-700">
                        {a.checkOut ? formatDateTime(a.checkOut) : '-'}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    on_time: 'bg-emerald-100 text-emerald-800',
    tolerable: 'bg-yellow-100 text-yellow-800',
    late: 'bg-orange-100 text-orange-800',
    very_late: 'bg-red-100 text-red-800',
    absent: 'bg-gray-100 text-gray-600',
    pending: 'bg-gray-100 text-gray-500',
  }
  const labels: Record<string, string> = {
    on_time: '🟢 A tiempo',
    tolerable: '🟡 Tolerable',
    late: '🟠 Tarde',
    very_late: '🔴 Muy tarde',
    absent: '⚫ Ausente',
    pending: '⬜ Pendiente',
  }

  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[status] ?? 'bg-gray-100 text-gray-600'}`}>
      {labels[status] ?? status}
    </span>
  )
}
