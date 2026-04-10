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

  const stepNumber = step === 'scan' ? 1 : step === 'sign' ? 2 : 3

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-4 flex-shrink-0">
        <div className="max-w-lg mx-auto flex items-center gap-3 h-14">
          <button
            onClick={() => { stopCamera(); router.back() }}
            className="text-stone-400 hover:text-stone-700 transition-colors flex-shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="flex-1 min-w-0">
            <h1
              className="text-sm font-bold text-stone-900 leading-none"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              Registrar Entrada
            </h1>
            <p className="text-stone-400 text-xs mt-0.5">
              {step === 'scan' && (scanning ? 'Apuntá al QR de la pantalla' : 'Escaneá el QR de la empresa')}
              {step === 'sign' && 'Firmá para confirmar tu entrada'}
              {step === 'done' && 'Entrada registrada con éxito'}
            </p>
          </div>
          {/* Step indicator */}
          <div className="flex items-center gap-1 flex-shrink-0">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`w-2 h-2 rounded-full transition-colors ${
                  n < stepNumber ? 'bg-emerald-500' :
                  n === stepNumber ? 'bg-emerald-600' :
                  'bg-stone-200'
                }`}
              />
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-4 flex flex-col gap-4">

        {/* GPS pill */}
        <div className={`rounded-xl px-3 py-2 flex items-center gap-2 text-xs ${
          geo.status === 'ok'
            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
            : 'bg-stone-100 border border-stone-200 text-stone-400'
        }`}>
          {geo.status === 'loading' && (
            <span className="animate-spin inline-block w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full flex-shrink-0" />
          )}
          {geo.status === 'ok' && (
            <svg className="w-3 h-3 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
            </svg>
          )}
          <span>
            {geo.status === 'ok' && 'Ubicación obtenida'}
            {geo.status === 'loading' && 'Obteniendo ubicación...'}
            {(geo.status === 'idle' || geo.status === 'error') && 'Sin GPS (se registra igual)'}
          </span>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
            <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        {/* SCAN STEP */}
        {step === 'scan' && (
          <div className="flex flex-col gap-4">
            {/* Video viewfinder */}
            <div
              className={`relative bg-stone-900 rounded-2xl overflow-hidden ${scanning ? 'block' : 'hidden'}`}
              style={{ aspectRatio: '1' }}
            >
              <video
                ref={videoRef}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              {/* Rounded overlay guide */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                {/* Dark corners */}
                <div className="absolute inset-0 bg-black/40" style={{
                  maskImage: 'radial-gradient(ellipse 58% 58% at 50% 50%, transparent 65%, black 70%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 58% 58% at 50% 50%, transparent 65%, black 70%)',
                }} />
                {/* Guide box corners */}
                <div className="w-52 h-52 relative">
                  {/* Top-left */}
                  <div className="absolute top-0 left-0 w-8 h-8 border-t-3 border-l-3 border-white rounded-tl-lg" style={{ borderWidth: '3px' }} />
                  {/* Top-right */}
                  <div className="absolute top-0 right-0 w-8 h-8 border-t-3 border-r-3 border-white rounded-tr-lg" style={{ borderWidth: '3px', borderLeftWidth: 0, borderBottomWidth: 0 }} />
                  {/* Bottom-left */}
                  <div className="absolute bottom-0 left-0 w-8 h-8 border-b-3 border-l-3 border-white rounded-bl-lg" style={{ borderWidth: '3px', borderRightWidth: 0, borderTopWidth: 0 }} />
                  {/* Bottom-right */}
                  <div className="absolute bottom-0 right-0 w-8 h-8 border-b-3 border-r-3 border-white rounded-br-lg" style={{ borderWidth: '3px', borderLeftWidth: 0, borderTopWidth: 0 }} />
                </div>
              </div>
              <canvas ref={scanCanvasRef} className="hidden" />
            </div>

            {!scanning && (
              <div className="bg-white border border-stone-200 rounded-2xl p-8 flex flex-col items-center gap-4">
                <div className="w-20 h-20 bg-emerald-50 rounded-2xl flex items-center justify-center">
                  <svg className="w-10 h-10 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                  </svg>
                </div>
                <div className="text-center">
                  <p className="font-semibold text-stone-800 text-sm mb-1" style={{ fontFamily: "'Sora', sans-serif" }}>Escaneá el código QR</p>
                  <p className="text-stone-400 text-xs leading-relaxed">
                    Apuntá la cámara al QR que aparece en la pantalla de la empresa para registrar tu entrada
                  </p>
                </div>
              </div>
            )}

            <button
              onClick={scanning ? stopCamera : startCamera}
              className={`w-full py-4 rounded-2xl text-white text-base font-bold transition-colors ${
                scanning
                  ? 'bg-red-500 hover:bg-red-600'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {scanning ? 'Detener cámara' : 'Activar cámara'}
            </button>
          </div>
        )}

        {/* SIGN STEP */}
        {step === 'sign' && (
          <div className="flex flex-col gap-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-emerald-800" style={{ fontFamily: "'Sora', sans-serif" }}>
                  QR válido
                </p>
                <p className="text-xs text-emerald-600">Registrando tu entrada — firmá para confirmar</p>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl p-5">
              <p className="text-sm font-semibold text-stone-800 mb-3" style={{ fontFamily: "'Sora', sans-serif" }}>
                Tu firma
              </p>
              <div
                className="border-2 border-dashed border-stone-200 rounded-xl overflow-hidden bg-stone-50"
                style={{ height: 200 }}
              >
                <canvas
                  ref={sigCanvasRef}
                  className="w-full h-full touch-none"
                  style={{ height: 200 }}
                />
              </div>
              <button
                onClick={() => sigPadRef.current?.clear()}
                className="mt-2 text-xs text-stone-400 hover:text-stone-600 underline"
              >
                Borrar y volver a firmar
              </button>
            </div>

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full py-5 rounded-2xl text-white text-lg font-bold bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-200 disabled:text-stone-400 transition-colors"
              style={{ fontFamily: "'Sora', sans-serif" }}
            >
              {submitting ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Verificando...
                </span>
              ) : (
                'Confirmar Entrada'
              )}
            </button>

            <button
              onClick={() => { setScanned(null); setError(null); setStep('scan') }}
              className="w-full py-3 rounded-xl border border-stone-200 text-stone-500 hover:text-stone-700 bg-white font-medium text-sm transition-colors"
            >
              Volver a escanear
            </button>
          </div>
        )}

        {/* DONE STEP */}
        {step === 'done' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6 py-12">
            {/* Success circle */}
            <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center">
              <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>

            <div className="text-center">
              <h2
                className="text-2xl font-bold text-stone-900 mb-2"
                style={{ fontFamily: "'Sora', sans-serif" }}
              >
                {successMsg ?? '¡Listo!'}
              </h2>
              <p className="text-stone-400 text-sm">Tu asistencia fue registrada correctamente</p>
            </div>

            <div className="flex items-center gap-2 text-stone-400 text-xs">
              <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Redirigiendo...
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
