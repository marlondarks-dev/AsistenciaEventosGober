"use client"

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Printer, Download, Copy, Check, ArrowLeft, Calendar, MapPin, Smartphone, QrCode as QrCodeIcon } from 'lucide-react'
import Link from 'next/link'

interface QRPosterClientProps {
  eventId: string
  eventName: string
  eventDescription: string
  eventLocation: string
  eventStartDate: string | null
  eventEndDate: string | null
  eventStatus: string
}

export default function QRPosterClient({
  eventId,
  eventName,
  eventDescription,
  eventLocation,
  eventStartDate,
  eventStatus
}: QRPosterClientProps) {
  const [registerUrl, setRegisterUrl] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    const origin = window.location.origin
    const fullUrl = `${origin}/event/${eventId}/register`
    setRegisterUrl(fullUrl)

    QRCode.toDataURL(fullUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 900,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF'
      }
    })
      .then(url => setQrDataUrl(url))
      .catch(err => console.error('Error generating QR code:', err))
  }, [eventId])

  const formattedDate = eventStartDate
    ? new Date(eventStartDate).toLocaleDateString('es-CO', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      })
    : ''

  const handleCopy = () => {
    if (!registerUrl) return
    navigator.clipboard.writeText(registerUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownloadPosterPng = async () => {
    if (!qrDataUrl) return
    setDownloading(true)
    try {
      const canvas = document.createElement('canvas')
      const W = 1200
      const H = 1560
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      // Background
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, W, H)

      // Top gradient banner
      const grad = ctx.createLinearGradient(0, 0, W, 240)
      grad.addColorStop(0, '#0F172A')
      grad.addColorStop(0.5, '#1E3A8A')
      grad.addColorStop(1, '#2563EB')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, 230)

      // Institutional header text
      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      ctx.font = '700 24px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('GOBERNACIÓN DE NORTE DE SANTANDER', W / 2, 76)

      ctx.fillStyle = '#FFFFFF'
      ctx.font = '800 44px sans-serif'
      ctx.fillText('REGISTRO DE ASISTENCIA', W / 2, 140)

      ctx.fillStyle = '#BFDBFE'
      ctx.font = '600 26px sans-serif'
      ctx.fillText('Escanea el código QR con la cámara de tu celular', W / 2, 190)

      // Wrap event name
      ctx.fillStyle = '#0F172A'
      ctx.font = '800 46px sans-serif'
      const words = eventName.split(' ')
      const lines: string[] = []
      let currentLine = ''
      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word
        if (ctx.measureText(testLine).width > W - 140) {
          if (currentLine) lines.push(currentLine)
          currentLine = word
        } else {
          currentLine = testLine
        }
      }
      if (currentLine) lines.push(currentLine)

      let y = 310
      for (const line of lines.slice(0, 3)) {
        ctx.fillText(line, W / 2, y)
        y += 56
      }

      // Date & location
      ctx.fillStyle = '#475569'
      ctx.font = '600 26px sans-serif'
      const metaParts = [formattedDate, eventLocation].filter(Boolean)
      if (metaParts.length > 0) {
        ctx.fillText(metaParts.join('  •  '), W / 2, y + 12)
        y += 52
      }

      // QR Frame
      const qrSize = 720
      const qrX = (W - qrSize) / 2
      const qrY = Math.max(y + 24, 460)

      ctx.fillStyle = '#F8FAFC'
      ctx.strokeStyle = '#CBD5E1'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.roundRect(qrX - 36, qrY - 36, qrSize + 72, qrSize + 72, 32)
      ctx.fill()
      ctx.stroke()

      // Draw QR image
      await new Promise<void>((resolve, reject) => {
        const img = new Image()
        img.onload = () => {
          ctx.drawImage(img, qrX, qrY, qrSize, qrSize)
          resolve()
        }
        img.onerror = reject
        img.src = qrDataUrl
      })

      // Instructions footer
      const footY = qrY + qrSize + 95
      ctx.fillStyle = '#1E3A8A'
      ctx.font = '800 32px sans-serif'
      ctx.fillText('1. Abre tu cámara   •   2. Escanea el QR   •   3. Regístrate', W / 2, footY)

      ctx.fillStyle = '#64748B'
      ctx.font = '500 22px monospace'
      ctx.fillText(registerUrl, W / 2, footY + 54)

      const slug = eventName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40)

      const link = document.createElement('a')
      link.download = `QR_Registro_${slug || eventId}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch (e) {
      console.error('Error downloading poster PNG:', e)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F1F5F9', padding: '1.5rem 1rem' }}>
      <style dangerouslySetInnerHTML={{
        __html: `
          @media print {
            @page {
              size: portrait;
              margin: 8mm;
            }
            body {
              background: white !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print {
              display: none !important;
            }
            .poster-sheet {
              box-shadow: none !important;
              border: none !important;
              margin: 0 auto !important;
              max-width: 100% !important;
            }
          }
        `
      }} />

      {/* Top Action Toolbar (hidden when printing) */}
      <div
        className="no-print"
        style={{
          maxWidth: '780px',
          margin: '0 auto 1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          backgroundColor: '#FFFFFF',
          padding: '0.85rem 1.25rem',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 10px rgba(0,0,0,0.04)'
        }}
      >
        <Link
          href={`/admin/events/${eventId}`}
          className="btn btn-outline"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}
        >
          <ArrowLeft size={16} />
          Volver al Evento
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleCopy}
            className="btn btn-outline"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.5rem 0.9rem', fontSize: '0.85rem' }}
          >
            {copied ? <Check size={16} color="#10B981" /> : <Copy size={16} />}
            {copied ? 'Enlace Copiado' : 'Copiar Enlace'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPosterPng}
            disabled={!qrDataUrl || downloading}
            className="btn btn-outline"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.9rem',
              fontSize: '0.85rem',
              borderColor: '#BFDBFE',
              backgroundColor: '#EFF6FF',
              color: '#1D4ED8'
            }}
          >
            <Download size={16} />
            {downloading ? 'Generando...' : 'Descargar PNG'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1.1rem', fontSize: '0.85rem' }}
          >
            <Printer size={16} />
            Imprimir Afiche
          </button>
        </div>
      </div>

      {/* Warning if event is not ABIERTO */}
      {eventStatus !== 'ABIERTO' && (
        <div
          className="no-print"
          style={{
            maxWidth: '780px',
            margin: '0 auto 1rem',
            backgroundColor: '#FFFBEB',
            border: '1.5px solid #FDE68A',
            borderRadius: '12px',
            padding: '0.85rem 1.25rem',
            color: '#92400E',
            fontSize: '0.88rem',
            fontWeight: 600
          }}
        >
          ⚠️ Atención: Este evento se encuentra en estado <strong>{eventStatus}</strong>. Recuerda cambiarlo a <strong>ABIERTO</strong> en la configuración del evento para que las personas puedan completar su registro al escanear este QR.
        </div>
      )}

      {/* Printable Poster Card */}
      <div
        className="poster-sheet"
        style={{
          maxWidth: '780px',
          margin: '0 auto',
          backgroundColor: '#FFFFFF',
          borderRadius: '20px',
          overflow: 'hidden',
          border: '1px solid #E2E8F0',
          boxShadow: '0 20px 45px -15px rgba(15, 23, 42, 0.14)'
        }}
      >
        {/* Top Institutional Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 55%, #2563EB 100%)',
            color: '#FFFFFF',
            padding: '2.25rem 2rem',
            textAlign: 'center'
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'rgba(255,255,255,0.14)', padding: '0.35rem 1rem', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '0.9rem' }}>
            <QrCodeIcon size={15} />
            Gobernación de Norte de Santander
          </div>
          <h1 style={{ fontSize: '2.1rem', fontWeight: 800, margin: '0 0 0.4rem', letterSpacing: '-0.02em', lineHeight: 1.15 }}>
            REGISTRO DE ASISTENCIA
          </h1>
          <p style={{ margin: 0, fontSize: '1.05rem', color: '#DBEAFE', fontWeight: 500 }}>
            Escanea el código QR con la cámara de tu celular para inscribirte al ingresar
          </p>
        </div>

        {/* Body */}
        <div style={{ padding: '2.25rem 2rem 2.5rem', textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0F172A', margin: '0 0 0.75rem', lineHeight: 1.25 }}>
            {eventName}
          </h2>

          {eventDescription && (
            <p style={{ color: '#475569', fontSize: '0.95rem', maxWidth: '580px', margin: '0 auto 1rem', lineHeight: 1.5 }}>
              {eventDescription}
            </p>
          )}

          {(formattedDate || eventLocation) && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem', color: '#475569', fontSize: '0.92rem', fontWeight: 600, marginBottom: '2rem' }}>
              {formattedDate && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textTransform: 'capitalize' }}>
                  <Calendar size={17} color="#2563EB" />
                  {formattedDate}
                </span>
              )}
              {eventLocation && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <MapPin size={17} color="#2563EB" />
                  {eventLocation}
                </span>
              )}
            </div>
          )}

          {/* Huge QR Box */}
          <div
            style={{
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '1.5rem',
              backgroundColor: '#F8FAFC',
              border: '3px solid #E2E8F0',
              borderRadius: '24px',
              marginBottom: '2rem'
            }}
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Código QR de registro para ${eventName}`}
                style={{
                  width: '360px',
                  maxWidth: '100%',
                  height: 'auto',
                  display: 'block',
                  borderRadius: '12px',
                  backgroundColor: '#FFFFFF'
                }}
              />
            ) : (
              <div style={{ width: '360px', height: '360px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', fontWeight: 600 }}>
                Generando código QR...
              </div>
            )}
          </div>

          {/* 3-Step Visual Guide */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '1rem',
              maxWidth: '640px',
              margin: '0 auto 1.75rem',
              textAlign: 'center'
            }}
          >
            <div style={{ backgroundColor: '#EFF6FF', borderRadius: '14px', padding: '1rem 0.75rem', border: '1px solid #DBEAFE' }}>
              <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem', fontSize: '0.95rem' }}>1</div>
              <div style={{ fontWeight: 800, color: '#1E3A8A', fontSize: '0.88rem' }}>Abre tu cámara</div>
              <div style={{ color: '#475569', fontSize: '0.76rem', marginTop: '0.2rem' }}>Enfoca este código QR desde tu celular</div>
            </div>

            <div style={{ backgroundColor: '#EFF6FF', borderRadius: '14px', padding: '1rem 0.75rem', border: '1px solid #DBEAFE' }}>
              <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem', fontSize: '0.95rem' }}>2</div>
              <div style={{ fontWeight: 800, color: '#1E3A8A', fontSize: '0.88rem' }}>Abre el enlace</div>
              <div style={{ color: '#475569', fontSize: '0.76rem', marginTop: '0.2rem' }}>Toca la notificación que aparece en pantalla</div>
            </div>

            <div style={{ backgroundColor: '#F0FDF4', borderRadius: '14px', padding: '1rem 0.75rem', border: '1px solid #BBF7D0' }}>
              <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#10B981', color: '#FFFFFF', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.5rem', fontSize: '0.95rem' }}>3</div>
              <div style={{ fontWeight: 800, color: '#065F46', fontSize: '0.88rem' }}>Regístrate</div>
              <div style={{ color: '#475569', fontSize: '0.76rem', marginTop: '0.2rem' }}>Completa tus datos y presenta tu confirmación</div>
            </div>
          </div>

          {/* Direct Link Footer */}
          {registerUrl && (
            <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: '#64748B', fontSize: '0.82rem', wordBreak: 'break-all' }}>
              <Smartphone size={15} color="#2563EB" style={{ flexShrink: 0 }} />
              <span>Enlace directo: <strong style={{ color: '#1E293B' }}>{registerUrl}</strong></span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
