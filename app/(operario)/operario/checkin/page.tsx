'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import SignaturePad from 'signature_pad'

type GeoState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; lat: number; lon: number }
  | { status: 'error'; message: string }

type Step = 'scan' | 'sign' | 'done'

type ScannedData = { token: string; window: number }

export default function CheckInPage() {
  const router = useRouter()
  const [geo, setGeo] = useState<GeoState>({ status: 'idle' })
  const [step, setStep] = useState<Step>('scan')
  const [scanned, setScanned] = useState<ScannedData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sigPadRef = useRef<SignaturePad | null>(null)

  // Request GPS on mount (best-effort, doesn't block)
  useEffect(() => {
    if (!navigator.geolocation) {
      setGeo({ status: 'error', message: 'GPS no disponible en este navegador.' })
      return
    }
    setGeo({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: 'ok', lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => setGeo({ status: 'error', message: 'No se pudo obtener la ubicación.' }),
      { timeout: 15000, enableHighAccuracy: true }
    )
  }, [])

  // Process image from camera for QR
  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)

    const img = new Image()
    img.src = URL.createObjectURL(file)
    await new Promise((res) => { img.onload = res })

    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

    const jsQR = (await import('jsqr')).default
    const result = jsQR(imageData.data, imageData.width, imageData.height)

    if (!result) {
      setError('No se detectó ningún QR en la imagen. Intentá de nuevo con mejor iluminación.')
      return
    }

    try {
      const data = JSON.parse(result.data) as ScannedData
      if (!data.token || data.window === undefined) throw new Error()
      setScanned(data)
      setStep('sign')
    } catch {
      setError('QR inválido. Asegurate de escanear el QR de la pantalla de la empresa.')
    }
  }, [])

  // Init signature pad when step === 'sign'
  useEffect(() => {
    if (step !== 'sign' || !canvasRef.current) return
    const canvas = canvasRef.current
    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    canvas.width = canvas.offsetWidth * ratio
    canvas.height = canvas.offsetHeight * ratio
    canvas.getContext('2d')?.scale(ratio, ratio)
    sigPadRef.current = new SignaturePad(canvas, {
      backgroundColor: 'rgb(255,255,255)',
      penColor: 'rgb(6, 78, 59)',
    })
    return () => { sigPadRef.current?.off() }
  }, [step])

  const handleSubmit = useCallback(async () => {
    if (!scanned || !sigPadRef.current) return
    if (sigPadRef.current.isEmpty()) {
      setError('Por favor firmá antes de confirmar.')
      return
    }

    setSubmitting(true)
    setError(null)

    const signature = sigPadRef.current.toDataURL('image/png')
    const lat = geo.status === 'ok' ? geo.lat : null
    const lon = geo.status === 'ok' ? geo.lon : null

    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'checkin',
        token: scanned.token,
        window: scanned.window,
        lat,
        lon,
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
  }, [scanned, geo, router])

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
            <h1 className="text-lg font-bold">Registrar Entrada</h1>
            <p className="text-emerald-200 text-xs">
              {step === 'scan' && 'Sacá una foto al QR de la pantalla'}
              {step === 'sign' && 'Firmá para confirmar'}
              {step === 'done' && '¡Registrado!'}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-6 flex flex-col gap-4">

        {/* GPS status */}
        <div className={`rounded-xl p-3 flex items-center gap-2 text-sm ${
          geo.status === 'ok' ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' :
          geo.status === 'error' ? 'bg-amber-50 border border-amber-200 text-amber-700' :
          'bg-gray-100 border border-gray-200 text-gray-500'
        }`}>
          {geo.status === 'loading' && <span className="animate-spin inline-block w-4 h-4 border-2 border-emerald-400 border-t-transparent rounded-full flex-shrink-0" />}
          {geo.status === 'ok' && <span>📍</span>}
          {geo.status === 'idle' && <span>📍</span>}
          {geo.status === 'error' && <span>⚠️</span>}
          <span>
            {geo.status === 'loading' && 'Obteniendo ubicación GPS...'}
            {geo.status === 'ok' && 'Ubicación obtenida ✓'}
            {geo.status === 'idle' && 'Esperando GPS...'}
            {geo.status === 'error' && 'Sin ubicación GPS (se registrará igual)'}
          </span>
        </div>

        {/* Error message */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* STEP: SCAN */}
        {step === 'scan' && (
          <div className="flex flex-col gap-4">
            <div className="bg-white rounded-2xl shadow-sm p-6 flex flex-col items-center gap-4">
              <div className="w-20 h-20 bg-emerald-50 rounded-2xl flex items-center justify-center">
                <svg className="w-10 h-10 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div className="text-center">
                <p className="font-semibold text-gray-800">Escanear QR</p>
                <p className="text-sm text-gray-500 mt-1">Apuntá la cámara al QR que aparece en la pantalla de la empresa y sacá una foto</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-lg font-bold transition-colors"
              >
                📷 Abrir cámara
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
              <p className="text-sm text-amber-700">
                <strong>¿Cómo funciona?</strong> Tocá "Abrir cámara", enfocá el QR de la pantalla y sacá la foto. El código cambia cada 30 segundos.
              </p>
            </div>
          </div>
        )}

        {/* STEP: SIGNATURE */}
        {step === 'sign' && (
          <div className="flex flex-col gap-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
              <p className="text-sm font-semibold text-emerald-700">✅ QR válido — Registrando entrada</p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm p-4">
              <p className="text-sm font-semibold text-gray-800 mb-3">Firmá para confirmar</p>
              <div className="border-2 border-dashed border-gray-300 rounded-xl overflow-hidden bg-white" style={{ height: 180 }}>
                <canvas ref={canvasRef} className="w-full h-full touch-none" style={{ height: 180 }} />
              </div>
              <button onClick={() => sigPadRef.current?.clear()} className="mt-2 text-xs text-gray-400 underline">
                Borrar firma
              </button>
            </div>

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full py-5 rounded-2xl text-white text-xl font-bold transition-colors bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300"
            >
              {submitting ? 'Verificando...' : 'Confirmar Entrada'}
            </button>

            <button
              onClick={() => { setScanned(null); setError(null); setStep('scan') }}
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
