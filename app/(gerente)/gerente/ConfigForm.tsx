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
    <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Configuración de Horarios</h2>
      <form onSubmit={handleSubmit} className="flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Hora entrada</label>
          <input
            type="time"
            value={entryTime}
            onChange={(e) => setEntryTime(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Hora salida</label>
          <input
            type="time"
            value={exitTime}
            onChange={(e) => setExitTime(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Minutos tolerable</label>
          <input
            type="number"
            min={1}
            max={60}
            value={lateMinutes}
            onChange={(e) => setLateMinutes(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white w-24 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Minutos tarde</label>
          <input
            type="number"
            min={1}
            max={120}
            value={veryLateMinutes}
            onChange={(e) => setVeryLateMinutes(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white w-24 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            required
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </form>
      {feedback && (
        <p className={`mt-3 text-sm font-medium ${feedback.ok ? 'text-emerald-600' : 'text-red-600'}`}>
          {feedback.msg}
        </p>
      )}
      <p className="mt-2 text-xs text-gray-400">
        Tolerable: llega hasta {lateMinutes} min después de la entrada · Tarde: hasta {veryLateMinutes} min · Muy tarde: más de {veryLateMinutes} min
      </p>
    </div>
  )
}
