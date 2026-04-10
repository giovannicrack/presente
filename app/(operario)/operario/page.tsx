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

function formatDateShort(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', weekday: 'short' })
}

function statusLabel(status: string): { label: string; color: string; icon: string } {
  const present = ['on_time', 'tolerable', 'late', 'very_late']
  if (present.includes(status)) return { label: 'Presente', color: 'text-emerald-700 bg-emerald-50', icon: '✅' }
  if (status === 'absent') return { label: 'Ausente', color: 'text-red-700 bg-red-50', icon: '❌' }
  return { label: 'Pendiente', color: 'text-stone-500 bg-stone-100', icon: '○' }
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
  const todayStatus = todayAttendance ? statusLabel(todayAttendance.status) : null

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-4 py-0 flex-shrink-0">
        <div className="max-w-lg mx-auto flex items-center justify-between h-14">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-emerald-600 rounded-md flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <p
                className="text-stone-900 font-bold text-sm leading-none"
                style={{ fontFamily: "'Sora', sans-serif" }}
              >
                Presente
              </p>
              <p className="text-stone-400 text-xs leading-none mt-0.5">{session.name}</p>
            </div>
          </div>
          <form action={logout}>
            <button type="submit" className="text-stone-400 hover:text-stone-700 text-sm transition-colors">
              Salir
            </button>
          </form>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-5 space-y-4">

        {/* Hero — today status */}
        <div
          className={`rounded-2xl p-5 ${checkedInToday
            ? 'bg-emerald-600'
            : 'bg-white border border-stone-200'
          }`}
        >
          <p
            className={`text-xs font-semibold uppercase tracking-widest mb-3 ${checkedInToday ? 'text-emerald-200' : 'text-stone-400'}`}
          >
            Hoy — {today}
          </p>

          {todayAttendance ? (
            <>
              {/* Status badge */}
              <div className="flex items-center gap-2 mb-4">
                <span className="text-2xl">{todayStatus?.icon}</span>
                <span
                  className={`text-lg font-bold ${checkedInToday ? 'text-white' : 'text-stone-900'}`}
                  style={{ fontFamily: "'Sora', sans-serif" }}
                >
                  {todayStatus?.label}
                </span>
              </div>

              {/* Time row */}
              <div className="flex gap-4">
                <div className={`flex-1 rounded-xl p-3 ${checkedInToday ? 'bg-white/10' : 'bg-stone-50'}`}>
                  <p className={`text-xs mb-1 ${checkedInToday ? 'text-emerald-200' : 'text-stone-400'}`}>Entrada</p>
                  <p
                    className={`text-lg font-bold tabular-nums ${checkedInToday ? 'text-white' : 'text-stone-900'}`}
                    style={{ fontFamily: "'Sora', sans-serif" }}
                  >
                    {formatTime(todayAttendance.checkIn)}
                  </p>
                </div>
                <div className={`flex-1 rounded-xl p-3 ${checkedInToday ? 'bg-white/10' : 'bg-stone-50'}`}>
                  <p className={`text-xs mb-1 ${checkedInToday ? 'text-emerald-200' : 'text-stone-400'}`}>Salida</p>
                  <p
                    className={`text-lg font-bold tabular-nums ${checkedInToday ? 'text-white' : 'text-stone-900'}`}
                    style={{ fontFamily: "'Sora', sans-serif" }}
                  >
                    {formatTime(todayAttendance.checkOut)}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 py-2">
              <div className="w-10 h-10 rounded-full bg-stone-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-stone-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-stone-400 text-sm">Sin registros por hoy</p>
            </div>
          )}

          {/* Check-in button */}
          <Link
            href="/operario/checkin"
            className={`mt-4 w-full flex items-center justify-center gap-2 py-4 rounded-xl text-base font-bold transition-all ${
              checkedInToday
                ? 'bg-white/10 text-white/50 cursor-not-allowed pointer-events-none'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/25'
            }`}
            style={{ fontFamily: "'Sora', sans-serif" }}
          >
            {checkedInToday ? (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Entrada registrada
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                </svg>
                Registrar Entrada
              </>
            )}
          </Link>
        </div>

        {/* Month stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white border border-stone-200 rounded-2xl p-4 text-center">
            <p
              className="text-2xl font-bold text-emerald-600 tabular-nums"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {attendancePercent}%
            </p>
            <p className="text-xs text-stone-400 mt-1 font-medium">Asistencia</p>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4 text-center">
            <p
              className="text-2xl font-bold text-blue-600 tabular-nums"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {attended}
            </p>
            <p className="text-xs text-stone-400 mt-1 font-medium">Presencias</p>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4 text-center">
            <p
              className="text-2xl font-bold text-red-500 tabular-nums"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {monthStats.absent}
            </p>
            <p className="text-xs text-stone-400 mt-1 font-medium">Ausencias</p>
          </div>
        </div>

        {/* History */}
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100">
            <h2
              className="text-sm font-semibold text-stone-900"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              Historial del mes
            </h2>
          </div>
          <div className="divide-y divide-stone-50">
            {monthAttendances.length === 0 ? (
              <p className="text-stone-400 text-sm text-center py-10">Sin registros este mes</p>
            ) : (
              monthAttendances.map((a) => {
                const { label, color, icon } = statusLabel(a.status)
                return (
                  <div key={a.id} className="px-5 py-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-base flex-shrink-0">{icon}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone-900 capitalize">{formatDateShort(a.date)}</p>
                        <p className="text-xs text-stone-400 tabular-nums">
                          {a.checkIn ? `Entrada ${formatTime(a.checkIn)}` : 'Sin entrada'}
                          {a.checkOut ? ` · Salida ${formatTime(a.checkOut)}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs font-medium px-2.5 py-1 rounded-full flex-shrink-0 ml-3 ${color}`}>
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
