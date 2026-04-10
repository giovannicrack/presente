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
  const [scanning, setScanning] = useState(false)
  const [scanned, setScanned] = useState<ScannedData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const scanCanvasRef = useRef<HTMLCanvasElement>(null)
  const sigCanvasRef = useRef<HTMLCanvasElement>(null)
  const sigPadRef = useRef<SignaturePad | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number>(0)

  // GPS on mount — best-effort
  useEffect(() => {
    if (!navigator.geolocation) return
    setGeo({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: 'ok', lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => setGeo({ status: 'error', message: '' }),
      { timeout: 15000, enableHighAccuracy: true }
    )
  }, [])

  // Stop camera stream
  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setScanning(false)
  }, [])

  // Scan loop using jsQR
  const startScanLoop = useCallback(async () => {
    const jsQR = (await import('jsqr')).default
    const video = videoRef.current
    const canvas = scanCanvasRef.current
    if (!video || !canvas) return

    const ctx = canvas.getContext('2d')!

    function tick() {
      const v = videoRef.current
      const c = scanCanvasRef.current
      if (!v || !c) return
      if (v.readyState === 4 /* HAVE_ENOUGH_DATA */) {
        c.width = v.videoWidth
        c.height = v.videoHeight
        c.getContext('2d')!.drawImage(v, 0, 0)
        const imageData = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
        const result = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        })
        if (result) {
          try {
            const data = JSON.parse(result.data) as ScannedData
            if (!data.token || data.window === undefined) throw new Error()
            stopCamera()
            setScanned(data)
            setStep('sign')
            return
          } catch {
            // not a valid QR, keep scanning
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [stopCamera])

  // Start camera
  const startCamera = useCallback(async () => {
    setError(null)
    setScanning(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
        startScanLoop()
      }
    } catch {
      setError('No se pudo acceder a la cámara. Verificá los permisos en tu navegador.')
      setScanning(false)
    }
  }, [startScanLoop])

  // Stop camera when leaving scan step
  useEffect(() => {
    if (step !== 'scan') stopCamera()
    return () => { if (step === 'scan') stopCamera() }
  }, [step, stopCamera])

  // Init signature pad
  useEffect(() => {
    if (step !== 'sign' || !sigCanvasRef.current) return
    const canvas = sigCanvasRef.current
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

    const res = await fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'checkin',
        token: scanned.token,
        window: scanned.window,
        lat: geo.status === 'ok' ? geo.lat : null,
        lon: geo.status === 'ok' ? geo.lon : null,
        signature: sigPadRef.current.toDataURL('image/png'),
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
          <button onClick={() => { stopCamera(); router.back() }} className="text-emerald-200 hover:text-white">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 className="text-lg font-bold">Registrar Entrada</h1>
            <p className="text-emerald-200 text-xs">
              {step === 'scan' && (scanning ? 'Apuntá al QR de la pantalla' : 'Escaneá el QR de la empresa')}
              {step === 'sign' && 'Firmá para confirmar'}
              {step === 'done' && '¡Registrado!'}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-4 flex flex-col gap-4">

        {/* GPS pill */}
        <div className={`rounded-xl px-3 py-2 flex items-center gap-2 text-xs ${
          geo.status === 'ok' ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' :
          'bg-gray-100 border border-gray-200 text-gray-400'
        }`}>
          {geo.status === 'loading' && <span className="animate-spin inline-block w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full flex-shrink-0" />}
          <span>
            {geo.status === 'ok' && '📍 Ubicación obtenida'}
            {geo.status === 'loading' && 'Obteniendo ubicación...'}
            {(geo.status === 'idle' || geo.status === 'error') && '📍 Sin GPS (se registra igual)'}
          </span>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-600">{error}</div>
        )}

        {/* SCAN STEP */}
        {step === 'scan' && (
          <div className="flex flex-col gap-4">
            {/* Video viewfinder */}
            <div className={`relative bg-black rounded-2xl overflow-hidden ${scanning ? 'block' : 'hidden'}`} style={{ aspectRatio: '1' }}>
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              {/* Scan overlay */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-56 h-56 border-2 border-white rounded-xl opacity-70" />
              </div>
              <canvas ref={scanCanvasRef} className="hidden" />
            </div>

            {!scanning && (
              <div className="bg-white rounded-2xl shadow-sm p-8 flex flex-col items-center gap-5">
                <div className="w-20 h-20 bg-emerald-50 rounded-2xl flex items-center justify-center">
                  <svg className="w-10 h-10 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                  </svg>
                </div>
                <p className="text-center text-gray-500 text-sm">Apuntá la cámara al QR que aparece en la pantalla de la empresa</p>
              </div>
            )}

            <button
              onClick={scanning ? stopCamera : startCamera}
              className={`w-full py-4 rounded-2xl text-white text-lg font-bold transition-colors ${
                scanning ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {scanning ? '⏹ Detener cámara' : '📷 Activar cámara'}
            </button>
          </div>
        )}

        {/* SIGN STEP */}
        {step === 'sign' && (
          <div className="flex flex-col gap-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
              <p className="text-sm font-semibold text-emerald-700">✅ QR válido — Registrando entrada</p>
            </div>
            <div className="bg-white rounded-2xl shadow-sm p-4">
              <p className="text-sm font-semibold text-gray-800 mb-3">Firmá para confirmar</p>
              <div className="border-2 border-dashed border-gray-300 rounded-xl overflow-hidden bg-white" style={{ height: 180 }}>
                <canvas ref={sigCanvasRef} className="w-full h-full touch-none" style={{ height: 180 }} />
              </div>
              <button onClick={() => sigPadRef.current?.clear()} className="mt-2 text-xs text-gray-400 underline">
                Borrar firma
              </button>
            </div>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full py-5 rounded-2xl text-white text-xl font-bold bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 transition-colors"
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

        {/* DONE STEP */}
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
