'use client'

import { useState } from 'react'

type ConfigData = {
  entryTime: string
  exitTime: string
  lateMinutes: number
  veryLateMinutes: number
}

export default function ConfigForm({ initial }: { initial: ConfigData }) {
  const [entryTime, setEntryTime] = useState(initial.entryTime)
  const [exitTime, setExitTime] = useState(initial.exitTime)
  const [lateMinutes, setLateMinutes] = useState(String(initial.lateMinutes))
  const [veryLateMinutes, setVeryLateMinutes] = useState(String(initial.veryLateMinutes))
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryTime,
          exitTime,
          lateMinutes: Number(lateMinutes),
          veryLateMinutes: Number(veryLateMinutes),
        }),
      })
      const data = await res.json()
      if (data.success) {
        setFeedback({ ok: true, msg: 'Configuración guardada correctamente.' })
      } else {
        setFeedback({ ok: false, msg: data.message ?? 'Error al guardar.' })
      }
    } catch {
      setFeedback({ ok: false, msg: 'Error de red al guardar la configuración.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
      {/* Section header */}
      <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-3">
        <div className="w-8 h-8 bg-stone-100 rounded-lg flex items-center justify-center">
          <svg className="w-4 h-4 text-stone-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
        </div>
        <div>
          <h2
            className="text-sm font-semibold text-stone-900"
            style={{ fontFamily: "'Sora', sans-serif" }}
          >
            Configuración de horarios
          </h2>
          <p className="text-xs text-stone-400">Parámetros de puntualidad para el equipo</p>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="px-6 py-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <div>
            <label className="block text-xs font-medium text-stone-500 uppercase tracking-wider mb-2">
              Hora de entrada
            </label>
            <input
              type="time"
              value={entryTime}
              onChange={(e) => setEntryTime(e.target.value)}
              className="w-full border border-stone-200 rounded-lg px-3 py-2.5 text-sm text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 uppercase tracking-wider mb-2">
              Hora de salida
            </label>
            <input
              type="time"
              value={exitTime}
              onChange={(e) => setExitTime(e.target.value)}
              className="w-full border border-stone-200 rounded-lg px-3 py-2.5 text-sm text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 uppercase tracking-wider mb-2">
              Min. tolerable
            </label>
            <div className="relative">
              <input
                type="number"
                min={1}
                max={60}
                value={lateMinutes}
                onChange={(e) => setLateMinutes(e.target.value)}
                className="w-full border border-stone-200 rounded-lg px-3 py-2.5 text-sm text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent pr-10"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">min</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 uppercase tracking-wider mb-2">
              Min. tarde
            </label>
            <div className="relative">
              <input
                type="number"
                min={1}
                max={120}
                value={veryLateMinutes}
                onChange={(e) => setVeryLateMinutes(e.target.value)}
                className="w-full border border-stone-200 rounded-lg px-3 py-2.5 text-sm text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent pr-10"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">min</span>
            </div>
          </div>
        </div>

        {/* Footer row */}
        <div className="flex items-center justify-between mt-5 pt-5 border-t border-stone-100">
          <p className="text-xs text-stone-400">
            Tolerable: hasta {lateMinutes} min · Tarde: hasta {veryLateMinutes} min · Muy tarde: más de {veryLateMinutes} min
          </p>
          <div className="flex items-center gap-3">
            {feedback && (
              <p className={`text-xs font-medium ${feedback.ok ? 'text-emerald-600' : 'text-red-600'}`}>
                {feedback.msg}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 disabled:text-stone-400 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
