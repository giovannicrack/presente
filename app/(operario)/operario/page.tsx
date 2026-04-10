import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getSession } from '@/app/lib/session'
import { prisma } from '@/app/lib/db'
import { logout } from '@/app/actions/auth'

function getTodayArg(): string {
  return new Date(Date.now() - 3 * 3600000).toISOString().split('T')[0]
}

function getMonthRangeArg(): { start: string; end: string } {
  const now = new Date(Date.now() - 3 * 3600000)
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  const start = `${year}-${month}-01`
  const lastDay = new Date(Date.UTC(year, now.getUTCMonth() + 1, 0)).getUTCDate()
  const end = `${year}-${month}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

function formatTime(dt: Date | null): string {
  if (!dt) return '-'
  return new Date(dt).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
}

function statusLabel(status: string): { label: string; color: string } {
  const map: Record<string, { label: string; color: string }> = {
    on_time: { label: '🟢 A tiempo', color: 'text-emerald-800 bg-emerald-100' },
    tolerable: { label: '🟡 Tolerable', color: 'text-yellow-800 bg-yellow-100' },
    late: { label: '🟠 Tarde', color: 'text-orange-800 bg-orange-100' },
    very_late: { label: '🔴 Muy tarde', color: 'text-red-800 bg-red-100' },
    absent: { label: '⚫ Ausente', color: 'text-gray-600 bg-gray-100' },
    pending: { label: '⬜ Pendiente', color: 'text-gray-500 bg-gray-100' },
  }
  return map[status] ?? { label: status, color: 'text-gray-600 bg-gray-100' }
}

export default async function OperarioPage() {
  const session = await getSession()
  if (!session || session.role !== 'operario') {
    redirect('/login')
  }

  const today = getTodayArg()
  const { start, end } = getMonthRangeArg()

  const todayAttendance = await prisma.attendance.findUnique({
    where: { userId_date: { userId: session.id, date: today } },
  })

  const monthAttendances = await prisma.attendance.findMany({
    where: {
      userId: session.id,
      date: { gte: start, lte: end },
    },
    orderBy: { date: 'desc' },
  })

  const monthStats = {
    total: monthAttendances.length,
    present: monthAttendances.filter((a) => a.status === 'on_time').length,
    tolerable: monthAttendances.filter((a) => a.status === 'tolerable').length,
    late: monthAttendances.filter((a) => a.status === 'late').length,
    veryLate: monthAttendances.filter((a) => a.status === 'very_late').length,
    absent: monthAttendances.filter((a) => a.status === 'absent').length,
  }

  const attended = monthStats.present + monthStats.tolerable + monthStats.late + monthStats.veryLate
  const workingDays = attended + monthStats.absent
  const attendancePercent = workingDays > 0
    ? Math.round((attended / workingDays) * 100)
    : 0

  const checkedInToday = !!todayAttendance?.checkIn

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-emerald-700 text-white px-4 py-4 shadow-md">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold">Presente</h1>
            <p className="text-emerald-200 text-xs">{session.name}</p>
          </div>
          <form action={logout}>
            <button type="submit" className="text-emerald-200 hover:text-white text-sm transition-colors">
              Salir
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 space-y-6">
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Hoy — {today}
          </h2>

          {todayAttendance ? (
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Entrada</span>
                <span className="font-semibold text-gray-900">
                  {formatTime(todayAttendance.checkIn)}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Salida</span>
                <span className="font-semibold text-gray-900">
                  {formatTime(todayAttendance.checkOut)}
                </span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-gray-600">Estado</span>
                <span className={`text-sm font-medium px-3 py-1 rounded-full ${statusLabel(todayAttendance.status).color}`}>
                  {statusLabel(todayAttendance.status).label}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-gray-400 text-sm text-center py-4">Sin registros por hoy</p>
          )}

          <Link
            href="/operario/checkin"
            className={`mt-5 w-full flex items-center justify-center gap-2 py-4 rounded-xl text-lg font-bold transition-colors ${
              checkedInToday
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed pointer-events-none'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {checkedInToday ? (
              'Entrada registrada hoy'
            ) : (
              <>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                </svg>
                Registrar Entrada
              </>
            )}
          </Link>
        </div>

        <div className="bg-white rounded-2xl shadow-sm p-6">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Este mes
          </h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-emerald-50 rounded-xl p-4 text-center">
              <p className="text-3xl font-bold text-emerald-700">{attendancePercent}%</p>
              <p className="text-xs text-emerald-600 mt-1">Asistencia</p>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">A tiempo</span>
                <span className="font-semibold text-emerald-700">{monthStats.present}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Tolerables</span>
                <span className="font-semibold text-yellow-600">{monthStats.tolerable}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Tardanzas</span>
                <span className="font-semibold text-orange-600">{monthStats.late}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Muy tarde</span>
                <span className="font-semibold text-red-600">{monthStats.veryLate}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Ausencias</span>
                <span className="font-semibold text-gray-600">{monthStats.absent}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
              Historial del mes
            </h2>
          </div>
          <div className="divide-y divide-gray-50">
            {monthAttendances.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-8">Sin registros este mes</p>
            ) : (
              monthAttendances.map((a) => {
                const { label, color } = statusLabel(a.status)
                return (
                  <div key={a.id} className="px-6 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{a.date}</p>
                      <p className="text-xs text-gray-400">
                        {a.checkIn ? `Entrada: ${formatTime(a.checkIn)}` : 'Sin entrada'}
                        {a.checkOut ? ` · Salida: ${formatTime(a.checkOut)}` : ''}
                      </p>
                    </div>
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${color}`}>
                      {label}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
