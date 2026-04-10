'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import SignaturePad from 'signature_pad'

type GeoState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; lat: number; lon: number }
  | { status: 'error'; message: string }

type Step = 'type' | 'scan' | 'sign' | 'done'

type ScannedData = { token: string; window: number }

export default function CheckInPage() {
  const router = useRouter()
  const [type, setType] = useState<'checkin' | 'checkout'>('checkin')
  const [geo, setGeo] = useState<GeoState>({ status: 'idle' } as GeoState)
  const [step, setStep] = useState<Step>('type')
  const [scanned, setScanned] = useState<ScannedData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const scannerRef = useRef<HTMLDivElement>(null)
  const scannerInstanceRef = useRef<{ stop: () => Promise<void> } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sigPadRef = useRef<SignaturePad | null>(null)

  const requestGeo = useCallback(() => {
    if (!navigator.geolocation) {
      setGeo({ status: 'error', message: 'Tu navegador no soporta geolocalización.' })
      return
    }
    setGeo({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: 'ok', lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => setGeo({ status: 'error', message: `No se pudo obtener tu ubicación: ${err.message}` }),
      { timeout: 15000, enableHighAccuracy: true }
    )
  }, [])

  // Start QR scanner when step === 'scan'
  useEffect(() => {
    if (step !== 'scan') return

    let stopped = false

    async function startScanner() {
      const { Html5Qrcode } = await import('html5-qrcode')
      if (!scannerRef.current || stopped) return

      const scanner = new Html5Qrcode('qr-reader')
      scannerInstanceRef.current = scanner

      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText) => {
            if (stopped) return
            try {
              const data = JSON.parse(decodedText) as ScannedData
              if (!data.token || data.window === undefined) throw new Error()
              stopped = true
              scanner.stop().catch(() => {})
              setScanned(data)
              setStep('sign')
            } catch {
              setError('QR inválido. Asegurate de escanear el QR de la pantalla de la empresa.')
            }
          },
          undefined
        )
      } catch {
        setError('No se pudo acceder a la cámara. Verificá los permisos.')
        setStep('type')
      }
    }

    startScanner()

    return () => {
      stopped = true
      scannerInstanceRef.current?.stop().catch(() => {})
    }
  }, [step])

  // Init signature pad when step === 'sign'
  useEffect(() => {
    if (step !== 'sign' || !canvasRef.current) return

    const canvas = canvasRef.current
    // Size canvas to its display size
    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    canvas.width = canvas.offsetWidth * ratio
    canvas.height = canvas.offsetHeight * ratio
    canvas.getContext('2d')?.scale(ratio, ratio)

    sigPadRef.current = new SignaturePad(canvas, {
      backgroundColor: 'rgb(255,255,255)',
      penColor: 'rgb(6, 78, 59)',
    })

    return () => {
      sigPadRef.current?.off()
    }
  }, [step])

  const handleSubmit = useCallback(async () => {
    if (!scanned || geo.status !== 'ok' || !sigPadRef.current) return

    if (sigPadRef.current.isEmpty()) {
      setError('Por favor firmá antes de confirmar.')
      return
    }

    setSubmitting(true)
    setError(null)

    const signature = sigPadRef.current.toDataURL('image/png')

    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        token: scanned.token,
        window: scanned.window,
        lat: geo.lat,
        lon: geo.lon,
        signature,
      }),
    })

    const data = await res.json()
    setSubmitting(false)

    if (data.success) {
      setSuccessMsg(data.message)
      setStep('done')
      setTimeout(() => router.push('/operario'), 3000)
    } else {
      setError(data.message)
    }
  }, [scanned, geo, type, router])

  const resetToScan = () => {
    setScanned(null)
    setError(null)
    setStep('scan')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-emerald-700 text-white px-4 py-4 shadow-md">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <button onClick={() => router.back()} className="text-emerald-200 hover:text-white">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 className="text-lg font-bold">Registrar Asistencia</h1>
            <p className="text-emerald-200 text-xs">
              {step === 'type' && 'Seleccioná el tipo de registro'}
              {step === 'scan' && 'Escaneá el QR de la pantalla'}
              {step === 'sign' && 'Firmá para confirmar'}
              {step === 'done' && '¡Registrado!'}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-6 flex flex-col gap-4">

        {/* GPS status */}
        {geo.status !== 'idle' && (
          <div className={`rounded-xl p-3 flex items-center gap-2 text-sm ${
            geo.status === 'ok' ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' :
            geo.status === 'error' ? 'bg-red-50 border border-red-200 text-red-600' :
            'bg-gray-100 border border-gray-200 text-gray-500'
          }`}>
            {geo.status === 'loading' && <span className="animate-spin inline-block w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full flex-shrink-0" />}
            {geo.status === 'ok' && <span>📍</span>}
            {geo.status === 'error' && <span>⚠️</span>}
            <span>
              {geo.status === 'loading' && 'Obteniendo ubicación GPS... (aceptá el permiso)'}
              {geo.status === 'ok' && `Ubicación obtenida ✓`}
              {geo.status === 'error' && geo.message}
            </span>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* STEP: TYPE SELECTION */}
        {step === 'type' && (
          <div className="flex flex-col gap-4">
            <div className="flex gap-3">
              <button
                onClick={() => setType('checkin')}
                className={`flex-1 py-4 rounded-xl font-semibold text-lg transition-colors ${
                  type === 'checkin' ? 'bg-emerald-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                }`}
              >
                🟢 Entrada
              </button>
              <button
                onClick={() => setType('checkout')}
                className={`flex-1 py-4 rounded-xl font-semibold text-lg transition-colors ${
                  type === 'checkout' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                }`}
              >
                🔵 Salida
              </button>
            </div>

            <button
              onClick={() => { setError(null); requestGeo(); setStep('scan') }}
              className="w-full py-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xl font-bold transition-colors"
            >
              Escanear QR
            </button>
          </div>
        )}

        {/* STEP: QR SCANNER */}
        {step === 'scan' && (
          <div className="flex flex-col gap-4">
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div id="qr-reader" ref={scannerRef} className="w-full" />
            </div>
            <p className="text-center text-sm text-gray-500">
              Apuntá la cámara al QR que aparece en la pantalla de la empresa
            </p>
            <button
              onClick={() => setStep('type')}
              className="w-full py-3 rounded-xl border border-gray-200 text-gray-600 bg-white font-medium"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* STEP: SIGNATURE */}
        {step === 'sign' && (
          <div className="flex flex-col gap-4">
            <div className="bg-white rounded-2xl shadow-sm p-4">
              <p className="text-sm font-semibold text-gray-700 mb-1">✅ QR válido</p>
              <p className="text-xs text-gray-400">
                {type === 'checkin' ? 'Registrando entrada' : 'Registrando salida'}
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm p-4">
              <p className="text-sm font-semibold text-gray-800 mb-3">Firmá para confirmar</p>
              <div className="border-2 border-dashed border-gray-300 rounded-xl overflow-hidden" style={{ height: 180 }}>
                <canvas
                  ref={canvasRef}
                  className="w-full h-full touch-none"
                  style={{ height: 180 }}
                />
              </div>
              <button
                onClick={() => sigPadRef.current?.clear()}
                className="mt-2 text-xs text-gray-400 underline"
              >
                Borrar firma
              </button>
            </div>

            {geo.status === 'loading' && (
              <p className="text-center text-sm text-amber-600">⏳ Esperando confirmación de ubicación GPS...</p>
            )}
            {geo.status === 'error' && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-600">
                {(geo as {status:'error',message:string}).message}
                <button onClick={requestGeo} className="block mt-2 underline text-red-500">Reintentar</button>
              </div>
            )}
            <button
              onClick={handleSubmit}
              disabled={submitting || geo.status !== 'ok'}
              className={`w-full py-5 rounded-2xl text-white text-xl font-bold transition-colors ${
                type === 'checkin'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              } disabled:bg-gray-300`}
            >
              {submitting ? 'Verificando...' : type === 'checkin' ? 'Confirmar Entrada' : 'Confirmar Salida'}
            </button>

            <button
              onClick={resetToScan}
              className="w-full py-3 rounded-xl border border-gray-200 text-gray-600 bg-white font-medium"
            >
              Volver a escanear
            </button>
          </div>
        )}

        {/* STEP: DONE */}
        {step === 'done' && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="text-6xl">✅</div>
            <p className="text-xl font-bold text-emerald-700 text-center">{successMsg}</p>
            <p className="text-sm text-gray-400">Redirigiendo...</p>
          </div>
        )}
      </main>
    </div>
  )
}
