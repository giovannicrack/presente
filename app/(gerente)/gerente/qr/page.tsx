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

  const circumference = 2 * Math.PI * 44
  const dashOffset = circumference - (circumference * countdown) / 15

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden"
      style={{ background: 'linear-gradient(160deg, #022c22 0%, #064e3b 40%, #065f46 100%)' }}
    >
      {/* Subtle background rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-[700px] h-[700px] rounded-full border border-emerald-800/30" />
        <div className="absolute w-[500px] h-[500px] rounded-full border border-emerald-700/20" />
        <div className="absolute w-[300px] h-[300px] rounded-full border border-emerald-600/10" />
      </div>

      {/* Back link */}
      <Link
        href="/gerente"
        className="absolute top-6 left-6 text-emerald-400 hover:text-white transition-colors text-sm flex items-center gap-2 z-10"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Panel
      </Link>

      {/* Main content */}
      <div className="relative z-10 flex flex-col items-center text-center px-8">

        {/* Brand */}
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
            <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <span
            className="text-white font-bold text-lg"
            style={{ fontFamily: "'Sora', sans-serif" }}
          >
            Presente
          </span>
        </div>

        <h1
          className="text-3xl font-bold text-white mb-2"
          style={{ fontFamily: "'Sora', sans-serif" }}
        >
          Registrá tu asistencia
        </h1>
        <p className="text-emerald-300 text-base mb-10 max-w-xs">
          Escaneá el código QR con tu celular o ingresá el código de 6 dígitos
        </p>

        {/* QR card */}
        {loading ? (
          <div className="w-72 h-72 bg-white/5 backdrop-blur rounded-3xl flex items-center justify-center border border-white/10">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-emerald-300 border-t-transparent" />
          </div>
        ) : error ? (
          <div className="w-72 h-72 bg-red-950/50 rounded-3xl flex items-center justify-center border border-red-800/40">
            <div className="text-center">
              <p className="text-red-300 text-sm font-medium">{error}</p>
              <button
                onClick={fetchQR}
                className="mt-4 text-xs text-emerald-400 hover:text-white underline"
              >
                Reintentar
              </button>
            </div>
          </div>
        ) : qrData ? (
          <>
            {/* QR image */}
            <div className="bg-white p-5 rounded-3xl shadow-2xl mb-8" style={{ boxShadow: '0 0 80px rgba(52, 211, 153, 0.15)' }}>
              <img
                src={qrData.qr}
                alt="Código QR de asistencia"
                className="w-64 h-64"
              />
            </div>

            {/* Short code */}
            <div className="mb-8">
              <p className="text-emerald-400 text-xs font-medium uppercase tracking-widest mb-3">
                Código alternativo
              </p>
              <div
                className="text-7xl font-bold text-white tracking-widest tabular-nums"
                style={{ fontFamily: "'Sora', sans-serif", letterSpacing: '0.2em' }}
              >
                {qrData.shortCode}
              </div>
            </div>
          </>
        ) : null}

        {/* Countdown */}
        <div className="flex flex-col items-center gap-3">
          <div className="relative w-16 h-16">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="rgba(6, 78, 59, 0.6)"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="#34d399"
                strokeWidth="8"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                style={{ transition: 'stroke-dashoffset 0.9s linear' }}
              />
            </svg>
            <span
              className="absolute inset-0 flex items-center justify-center text-white text-xl font-bold tabular-nums"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {countdown}
            </span>
          </div>
          <p className="text-emerald-400 text-xs">segundos hasta el próximo código</p>
        </div>
      </div>
    </div>
  )
}
