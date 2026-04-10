'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'

type QRData = {
  qr: string
  window: number
  expiresIn: number
  shortCode: string
}

export default function QRDisplayPage() {
  const [qrData, setQrData] = useState<QRData | null>(null)
  const [countdown, setCountdown] = useState(15)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchQR = useCallback(async () => {
    try {
      const res = await fetch('/api/qr/current', { cache: 'no-store' })
      if (!res.ok) throw new Error('Error al obtener QR')
      const data: QRData = await res.json()
      setQrData(data)
      setCountdown(data.expiresIn)
      setError(null)
    } catch {
      setError('Error de conexión')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchQR()
  }, [fetchQR])

  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchQR()
          return 15
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [fetchQR])

  return (
    <div className="min-h-screen bg-emerald-900 flex flex-col items-center justify-center p-8">
      <Link
        href="/gerente"
        className="absolute top-6 left-6 text-emerald-300 hover:text-white transition-colors text-sm flex items-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Volver al Panel
      </Link>

      <div className="text-center">
        <h1 className="text-3xl font-bold text-white mb-2">Código QR de Asistencia</h1>
        <p className="text-emerald-300 mb-8">Escanea o ingresa el código para registrar tu asistencia</p>

        {loading ? (
          <div className="w-80 h-80 bg-white/10 rounded-2xl flex items-center justify-center">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-emerald-300 border-t-transparent" />
          </div>
        ) : error ? (
          <div className="w-80 h-80 bg-red-900/50 rounded-2xl flex items-center justify-center">
            <p className="text-red-300">{error}</p>
          </div>
        ) : qrData ? (
          <>
            <div className="inline-block bg-white p-4 rounded-2xl shadow-2xl mb-6">
              <img
                src={qrData.qr}
                alt="Código QR de asistencia"
                className="w-72 h-72"
              />
            </div>

            <div className="mb-6">
              <p className="text-emerald-300 text-sm mb-2">Código alternativo de 6 dígitos</p>
              <div className="text-6xl font-mono font-bold text-white tracking-widest">
                {qrData.shortCode}
              </div>
            </div>
          </>
        ) : null}

        <div className="flex items-center justify-center gap-3 mt-4">
          <div className="relative w-12 h-12">
            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#065f46"
                strokeWidth="4"
              />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#34d399"
                strokeWidth="4"
                strokeDasharray={`${(2 * Math.PI * 20 * countdown) / 15} ${2 * Math.PI * 20}`}
                strokeLinecap="round"
                style={{ transition: 'stroke-dasharray 0.9s linear' }}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-white text-sm font-bold">
              {countdown}
            </span>
          </div>
          <p className="text-emerald-300 text-sm">segundos hasta el próximo código</p>
        </div>
      </div>
    </div>
  )
}
