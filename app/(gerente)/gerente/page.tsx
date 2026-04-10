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

function formatDateLong(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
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
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="bg-white border-b border-stone-200 px-6 py-0 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-emerald-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <svg className="w-4.5 h-4.5 text-white w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <span
                className="text-stone-900 font-bold text-base leading-none"
                style={{ fontFamily: "'Sora', sans-serif" }}
              >
                Presente
              </span>
              <p className="text-stone-400 text-xs leading-none mt-0.5">Panel del Gerente</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-stone-500 text-sm hidden sm:block">
              {session.name}
            </span>
            <Link
              href="/gerente/qr"
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
              </svg>
              QR
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="text-stone-500 hover:text-stone-800 px-3 py-2 rounded-lg text-sm font-medium transition-colors border border-stone-200 hover:border-stone-300"
              >
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">

        {/* Date line */}
        <div>
          <h1
            className="text-2xl font-bold text-stone-900 capitalize"
            style={{ fontFamily: "'Sora', sans-serif" }}
          >
            {formatDateLong(today)}
          </h1>
          <p className="text-stone-400 text-sm mt-0.5">Resumen de asistencia de hoy</p>
        </div>

        {/* Stats bar — horizontal strip */}
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="flex divide-x divide-stone-100">
            <StatCell value={todayStats.onTime} label="Presentes" valueColor="text-emerald-600" />
            <StatCell value={todayStats.tolerable} label="Tolerables" valueColor="text-yellow-500" />
            <StatCell value={todayStats.late} label="Tardanzas" valueColor="text-orange-500" />
            <StatCell value={todayStats.veryLate} label="Muy tarde" valueColor="text-red-600" />
            <StatCell value={todayStats.absent} label="Ausentes" valueColor="text-stone-400" />
          </div>
        </div>

        {/* Config */}
        <ConfigForm
          initial={{
            entryTime: config.entryTime,
            exitTime: config.exitTime,
            lateMinutes: config.lateMinutes,
            veryLateMinutes: config.veryLateMinutes,
          }}
        />

        {/* Filter bar */}
        <div className="bg-white rounded-2xl border border-stone-200 p-5">
          <h2
            className="text-sm font-semibold text-stone-900 mb-4"
            style={{ fontFamily: "'Sora', sans-serif" }}
          >
            Filtrar registros
          </h2>
          <form method="GET" className="flex flex-wrap gap-3 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-stone-500 uppercase tracking-wider">Empleado</label>
              <select
                name="userId"
                defaultValue={userId ?? ''}
                className="border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              >
                <option value="">Todos los empleados</option>
                {allUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-stone-500 uppercase tracking-wider">Desde</label>
              <input
                type="date"
                name="startDate"
                defaultValue={startDate ?? ''}
                className="border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-stone-500 uppercase tracking-wider">Hasta</label>
              <input
                type="date"
                name="endDate"
                defaultValue={endDate ?? ''}
                className="border border-stone-200 rounded-lg px-3 py-2 text-sm text-stone-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              />
            </div>
            <div className="flex gap-2 items-center">
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                Filtrar
              </button>
              <Link
                href="/gerente"
                className="text-stone-500 hover:text-stone-700 px-4 py-2 rounded-lg text-sm font-medium transition-colors border border-stone-200 hover:border-stone-300"
              >
                Limpiar
              </Link>
              <a
                href={`/api/export?${exportParams.toString()}`}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Excel
              </a>
            </div>
          </form>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
            <h2
              className="text-sm font-semibold text-stone-900"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              Registros de asistencia
            </h2>
            <span className="text-xs text-stone-400 font-medium bg-stone-100 px-2.5 py-1 rounded-full">
              {attendances.length} registros
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100">
                  <th className="px-6 py-3 text-left text-xs font-semibold text-stone-400 uppercase tracking-wider">Empleado</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-stone-400 uppercase tracking-wider">Fecha</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-stone-400 uppercase tracking-wider">Entrada</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-stone-400 uppercase tracking-wider">Salida</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-stone-400 uppercase tracking-wider">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {attendances.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-16 text-center">
                      <p className="text-stone-400 text-sm">No hay registros para los filtros seleccionados.</p>
                    </td>
                  </tr>
                ) : (
                  attendances.map((a) => (
                    <tr key={a.id} className="hover:bg-stone-50 transition-colors">
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-stone-900">{a.user.name}</p>
                          <p className="text-stone-400 text-xs mt-0.5">{a.user.username}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-stone-600 tabular-nums">{a.date}</td>
                      <td className="px-6 py-4 text-stone-600 tabular-nums">
                        {a.checkIn ? formatDateTime(a.checkIn) : <span className="text-stone-300">—</span>}
                      </td>
                      <td className="px-6 py-4 text-stone-600 tabular-nums">
                        {a.checkOut ? formatDateTime(a.checkOut) : <span className="text-stone-300">—</span>}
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

function StatCell({ value, label, valueColor }: { value: number; label: string; valueColor: string }) {
  return (
    <div className="flex-1 px-6 py-5 text-center min-w-0">
      <p className={`text-3xl font-bold tabular-nums ${valueColor}`} style={{ fontFamily: "'Sora', sans-serif" }}>
        {value}
      </p>
      <p className="text-xs text-stone-400 font-medium mt-1 truncate">{label}</p>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { bg: string; text: string; dot: string; label: string }> = {
    on_time:  { bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500', label: 'A tiempo' },
    tolerable:{ bg: 'bg-yellow-50',  text: 'text-yellow-700',  dot: 'bg-yellow-400',  label: 'Tolerable' },
    late:     { bg: 'bg-orange-50',  text: 'text-orange-700',  dot: 'bg-orange-500',  label: 'Tarde' },
    very_late:{ bg: 'bg-red-50',     text: 'text-red-700',     dot: 'bg-red-500',     label: 'Muy tarde' },
    absent:   { bg: 'bg-stone-100',  text: 'text-stone-500',   dot: 'bg-stone-400',   label: 'Ausente' },
    pending:  { bg: 'bg-stone-100',  text: 'text-stone-400',   dot: 'bg-stone-300',   label: 'Pendiente' },
  }
  const c = config[status] ?? config.pending

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${c.bg} ${c.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${c.dot}`} />
      {c.label}
    </span>
  )
}
