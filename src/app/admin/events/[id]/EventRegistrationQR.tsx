"use client"

import { useEffect, useState } from 'react'
import Link from 'next/link'
import QRCode from 'qrcode'
import {
  QrCode,
  Copy,
  Check,
  Download,
  Printer,
  Maximize2,
  X,
  ExternalLink,
  Share2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react'

interface EventRegistrationQRProps {
  eventId: string
  eventName: string
  eventLocation?: string | null
  eventStartDate?: string | null
  eventStatus: string
  justCreated?: boolean
}

export default function EventRegistrationQR({
  eventId,
  eventName,
  eventLocation,
  eventStartDate,
  eventStatus,
  justCreated = false
}: EventRegistrationQRProps) {
  const [registerUrl, setRegisterUrl] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    const origin = window.location.origin
    const fullUrl = `${origin}/event/${eventId}/register`
    setRegisterUrl(fullUrl)

    QRCode.toDataURL(fullUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 800,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF'
      }
    })
      .then(url => setQrDataUrl(url))
      .catch(err => console.error('Error generating registration QR:', err))
  }, [eventId])

  useEffect(() => {
    if (!fullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen])

  const formattedDate = eventStartDate
    ? new Date(eventStartDate).toLocaleDateString('es-CO', {
        day: '2-digit',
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

  const handleShareWhatsApp = () => {
    if (!registerUrl) return
    const lines = [
      `📋 *Inscripción al Evento: ${eventName}*`,
      formattedDate ? `📅 Fecha: ${formattedDate}` : '',
      eventLocation ? `📍 Lugar: ${eventLocation}` : '',
      '',
      'Regístrate aquí:',
      registerUrl
    ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    const text = encodeURIComponent(lines.join('\n'))
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
  }

  const handleDownloadQR = async () => {
    if (!qrDataUrl) return
    setDownloading(true)
    try {
      const canvas = document.createElement('canvas')
      const W = 1000
      const H = 1260
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      // Background
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, W, H)

      // Top header band
      const grad = ctx.createLinearGradient(0, 0, W, 190)
      grad.addColorStop(0, '#0F172A')
      grad.addColorStop(0.55, '#1E3A8A')
      grad.addColorStop(1, '#2563EB')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, 180)

      ctx.fillStyle = 'rgba(255,255,255,0.88)'
      ctx.font = '700 20px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('GOBERNACIÓN DE NORTE DE SANTANDER', W / 2, 62)

      ctx.fillStyle = '#FFFFFF'
      ctx.font = '800 36px sans-serif'
      ctx.fillText('ESCANEA PARA REGISTRARTE', W / 2, 118)

      ctx.fillStyle = '#BFDBFE'
      ctx.font = '600 20px sans-serif'
      ctx.fillText('Abre la cámara de tu celular y enfoca el código QR', W / 2, 154)

      // Event Title wrapped
      ctx.fillStyle = '#0F172A'
      ctx.font = '800 34px sans-serif'
      const words = eventName.split(' ')
      const lines: string[] = []
      let current = ''
      for (const word of words) {
        const test = current ? `${current} ${word}` : word
        if (ctx.measureText(test).width > W - 120) {
          if (current) lines.push(current)
          current = word
        } else {
          current = test
        }
      }
      if (current) lines.push(current)

      let y = 245
      for (const line of lines.slice(0, 2)) {
        ctx.fillText(line, W / 2, y)
        y += 44
      }

      // Meta subtitle
      const meta = [formattedDate, eventLocation].filter(Boolean).join(' • ')
      if (meta) {
        ctx.fillStyle = '#475569'
        ctx.font = '600 21px sans-serif'
        ctx.fillText(meta, W / 2, y + 8)
      }

      // QR container
      const qrSize = 620
      const qrX = (W - qrSize) / 2
      const qrY = 365

      ctx.fillStyle = '#F8FAFC'
      ctx.strokeStyle = '#CBD5E1'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.roundRect(qrX - 28, qrY - 28, qrSize + 56, qrSize + 56, 26)
      ctx.fill()
      ctx.stroke()

      await new Promise<void>((resolve, reject) => {
        const img = new Image()
        img.onload = () => {
          ctx.drawImage(img, qrX, qrY, qrSize, qrSize)
          resolve()
        }
        img.onerror = reject
        img.src = qrDataUrl
      })

      // Footer instructions & URL
      ctx.fillStyle = '#1E3A8A'
      ctx.font = '800 26px sans-serif'
      ctx.fillText('Registro rápido de asistencia al ingreso', W / 2, qrY + qrSize + 82)

      ctx.fillStyle = '#64748B'
      ctx.font = '500 18px monospace'
      ctx.fillText(registerUrl, W / 2, qrY + qrSize + 124)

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
      console.error('Error downloading QR image:', e)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <div
        id="event-registration-qr"
        className="card"
        style={{
          marginBottom: '1.5rem',
          borderRadius: '16px',
          padding: '1.35rem 1.5rem',
          border: justCreated ? '2px solid #10B981' : '1.5px solid #DBEAFE',
          background: justCreated
            ? 'linear-gradient(135deg, #F0FDF4 0%, #FFFFFF 45%, #EFF6FF 100%)'
            : 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 100%)',
          boxShadow: justCreated
            ? '0 10px 28px -8px rgba(16, 185, 129, 0.22)'
            : '0 4px 15px rgba(37, 99, 235, 0.06)'
        }}
      >
        {/* Success banner right after creating an event */}
        {justCreated && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              backgroundColor: '#DCFCE7',
              border: '1px solid #86EFAC',
              color: '#166534',
              borderRadius: '10px',
              padding: '0.7rem 1rem',
              marginBottom: '1.15rem',
              fontSize: '0.88rem',
              fontWeight: 700
            }}
          >
            <CheckCircle2 size={18} color="#16A34A" style={{ flexShrink: 0 }} />
            <span>
              ¡Evento creado exitosamente! Aquí tienes el enlace y el código QR listos para compartir o ubicar en el ingreso del evento.
            </span>
          </div>
        )}

        {/* Warning if event status is not ABIERTO */}
        {eventStatus !== 'ABIERTO' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
              backgroundColor: '#FFFBEB',
              border: '1px solid #FDE68A',
              color: '#92400E',
              borderRadius: '10px',
              padding: '0.65rem 1rem',
              marginBottom: '1.15rem',
              fontSize: '0.83rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={16} color="#D97706" style={{ flexShrink: 0 }} />
              <span>
                El evento está en estado <strong>{eventStatus}</strong>. Para que las personas puedan registrarse al escanear el QR, cámbialo a <strong>ABIERTO</strong>.
              </span>
            </div>
            <Link
              href={`/admin/events/${eventId}/edit`}
              style={{
                fontSize: '0.78rem',
                fontWeight: 800,
                color: '#B45309',
                textDecoration: 'underline',
                whiteSpace: 'nowrap'
              }}
            >
              Cambiar estado →
            </Link>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.5rem',
            flexWrap: 'wrap'
          }}
        >
          {/* QR Preview Box */}
          <div
            onClick={() => qrDataUrl && setFullscreen(true)}
            title="Haz clic para ampliar en pantalla completa"
            style={{
              backgroundColor: '#FFFFFF',
              border: '2px solid #E2E8F0',
              borderRadius: '16px',
              padding: '0.75rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              cursor: qrDataUrl ? 'pointer' : 'default',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
              flexShrink: 0
            }}
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR de registro para ${eventName}`}
                style={{ width: '156px', height: '156px', display: 'block', borderRadius: '8px' }}
              />
            ) : (
              <div
                style={{
                  width: '156px',
                  height: '156px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#94A3B8',
                  fontSize: '0.8rem'
                }}
              >
                Generando QR...
              </div>
            )}
            <span
              style={{
                marginTop: '0.4rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#2563EB',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem'
              }}
            >
              <Maximize2 size={11} />
              Ampliar QR
            </span>
          </div>

          {/* Info & Action Controls */}
          <div style={{ flex: 1, minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    backgroundColor: '#EFF6FF',
                    color: '#2563EB'
                  }}
                >
                  <QrCode size={16} />
                </span>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#0F172A' }}>
                  Enlace y Código QR de Registro para Asistentes
                </h2>
              </div>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B', lineHeight: 1.45 }}>
                Comparte el enlace o muestra este QR en la entrada del evento para que las personas lo escaneen con su celular y se registren directamente.
              </p>
            </div>

            {/* Direct Link Bar */}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                readOnly
                value={registerUrl || `/event/${eventId}/register`}
                onClick={e => (e.target as HTMLInputElement).select()}
                style={{
                  flex: 1,
                  minWidth: '220px',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '10px',
                  border: '1.5px solid #CBD5E1',
                  backgroundColor: '#F8FAFC',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontFamily: 'monospace'
                }}
              />
              <button
                type="button"
                onClick={handleCopy}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.55rem 0.95rem',
                  fontSize: '0.83rem'
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? 'Copiado' : 'Copiar Enlace'}
              </button>
            </div>

            {/* Action Buttons Row */}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleDownloadQR}
                disabled={!qrDataUrl || downloading}
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.85rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  backgroundColor: '#EFF6FF',
                  borderColor: '#BFDBFE',
                  color: '#1D4ED8'
                }}
              >
                <Download size={15} />
                {downloading ? 'Generando PNG...' : 'Descargar QR (PNG)'}
              </button>

              <Link
                href={`/event/${eventId}/qr`}
                target="_blank"
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.85rem',
                  fontSize: '0.8rem',
                  fontWeight: 700
                }}
              >
                <Printer size={15} />
                Imprimir Afiche QR
              </Link>

              <button
                type="button"
                onClick={() => setFullscreen(true)}
                disabled={!qrDataUrl}
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.85rem',
                  fontSize: '0.8rem',
                  fontWeight: 700
                }}
              >
                <Maximize2 size={15} />
                Pantalla Completa
              </button>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                disabled={!registerUrl}
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.85rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  backgroundColor: '#F0FDF4',
                  borderColor: '#BBF7D0',
                  color: '#15803D'
                }}
              >
                <Share2 size={15} />
                Enviar por WhatsApp
              </button>

              <Link
                href={`/event/${eventId}/register`}
                target="_blank"
                className="btn btn-outline"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.85rem',
                  fontSize: '0.8rem',
                  fontWeight: 700
                }}
              >
                <ExternalLink size={15} />
                Abrir Formulario
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Kiosk / Projector Modal */}
      {fullscreen && qrDataUrl && (
        <div
          onClick={() => setFullscreen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
            backdropFilter: 'blur(6px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '24px',
              maxWidth: '560px',
              width: '100%',
              padding: '2rem',
              textAlign: 'center',
              position: 'relative',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.45)'
            }}
          >
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              aria-label="Cerrar pantalla completa"
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                border: '1px solid #E2E8F0',
                backgroundColor: '#F8FAFC',
                color: '#475569',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0
              }}
            >
              <X size={20} />
            </button>

            <span
              style={{
                display: 'inline-block',
                fontSize: '0.75rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#2563EB',
                backgroundColor: '#EFF6FF',
                padding: '0.3rem 0.85rem',
                borderRadius: '999px',
                marginBottom: '0.75rem'
              }}
            >
              Escanea para registrarte
            </span>

            <h2 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0F172A', margin: '0 0 0.35rem', lineHeight: 1.25 }}>
              {eventName}
            </h2>

            {(formattedDate || eventLocation) && (
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.88rem', color: '#64748B', fontWeight: 600 }}>
                {[formattedDate, eventLocation].filter(Boolean).join(' • ')}
              </p>
            )}

            <div
              style={{
                display: 'inline-block',
                padding: '1rem',
                backgroundColor: '#F8FAFC',
                border: '2px solid #E2E8F0',
                borderRadius: '20px',
                marginBottom: '1.25rem'
              }}
            >
              <img
                src={qrDataUrl}
                alt={`Código QR de ${eventName}`}
                style={{ width: '340px', maxWidth: '100%', height: 'auto', display: 'block', borderRadius: '10px' }}
              />
            </div>

            <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: '#475569', fontWeight: 600 }}>
              Abre la cámara de tu celular, apunta al código QR y completa tu inscripción.
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleDownloadQR}
                disabled={downloading}
                className="btn btn-primary"
                style={{ fontSize: '0.85rem', gap: '0.4rem' }}
              >
                <Download size={16} />
                {downloading ? 'Generando...' : 'Descargar PNG'}
              </button>
              <Link
                href={`/event/${eventId}/qr`}
                target="_blank"
                className="btn btn-outline"
                style={{ fontSize: '0.85rem', gap: '0.4rem' }}
              >
                <Printer size={16} />
                Imprimir Afiche
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
