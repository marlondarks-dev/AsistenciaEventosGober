import Link from 'next/link'
import prisma from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { getEventAdditionalData } from '@/lib/event-data'
import DashboardEventSelect from './DashboardEventSelect'
import {
  Users,
  Calendar,
  CheckCircle2,
  QrCode,
  Printer,
  Clock,
  Plus,
  ShieldCheck,
  TrendingUp,
  MapPin,
  Upload,
  Settings,
  BarChart3,
  Award,
  ChevronRight,
  Edit3,
  Eye,
  Layers,
  UserCheck,
} from 'lucide-react'

export const instant = false

function formatShortDate(date: Date | string) {
  return new Date(date).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  })
}

function formatTimeStamp(date: Date | string) {
  return new Date(date).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  })
}

function getStatusStyle(status: string) {
  if (status === 'ABIERTO') {
    return {
      bg: '#DCFCE7',
      color: '#15803D',
      border: '#BBF7D0',
      dot: '#10B981',
    }
  }
  if (status === 'BORRADOR') {
    return {
      bg: '#FEF3C7',
      color: '#B45309',
      border: '#FDE68A',
      dot: '#F59E0B',
    }
  }
  return {
    bg: '#F1F5F9',
    color: '#475569',
    border: '#CBD5E1',
    dot: '#64748B',
  }
}

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>
}) {
  const [params, session, allEventsRaw, regStatsByEvent] = await Promise.all([
    searchParams,
    getSession(),
    prisma.event.findMany({
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.registration.groupBy({
      by: ['eventId', 'status'],
      _count: { id: true },
    }),
  ])

  // Build per-event counters without mixing across events
  const statsMap = new Map<
    string,
    { total: number; attended: number; pending: number; cancelled: number }
  >()
  for (const row of regStatsByEvent) {
    const current = statsMap.get(row.eventId) || {
      total: 0,
      attended: 0,
      pending: 0,
      cancelled: 0,
    }
    const count = row._count.id
    current.total += count
    if (row.status === 'ASISTIO') current.attended += count
    else if (row.status === 'CANCELADO') current.cancelled += count
    else current.pending += count
    statsMap.set(row.eventId, current)
  }

  // Sort: ABIERTO events first, then by startDate desc
  const events = [...allEventsRaw]
    .sort((a, b) => {
      const aOpen = a.status === 'ABIERTO' ? 0 : 1
      const bOpen = b.status === 'ABIERTO' ? 0 : 1
      if (aOpen !== bOpen) return aOpen - bOpen
      return new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
    })
    .map((ev) => {
      const s = statsMap.get(ev.id) || {
        total: 0,
        attended: 0,
        pending: 0,
        cancelled: 0,
      }
      const rate = s.total > 0 ? Math.round((s.attended / s.total) * 100) : 0
      return {
        ...ev,
        totalRegistrations: s.total,
        attendedCount: s.attended,
        pendingCount: s.pending,
        cancelledCount: s.cancelled,
        attendanceRate: rate,
      }
    })

  const activeEventsCount = events.filter((e) => e.status === 'ABIERTO').length

  // Determine the selected event (URL ?eventId -> user's assignedEventId -> first open/latest event)
  const requestedId = params?.eventId || session?.assignedEventId || undefined
  const selectedEvent =
    (requestedId ? events.find((e) => e.id === requestedId) : undefined) ||
    events[0] ||
    null

  // Fetch metrics strictly isolated to selectedEvent.id
  let menCount = 0
  let womenCount = 0
  let otherSexCount = 0
  let municipalitiesCount = 0
  let topMunicipalities: { municipality: string; count: number }[] = []
  let recentRegistrations: Array<{
    id: string
    eventId: string
    status: string
    registeredAt: Date
    attendedAt: Date | null
    person: {
      firstName: string
      lastName: string
      documentType: string
      documentNumber: string
      municipality: string | null
      additionalData: string | null
    }
  }> = []

  if (selectedEvent) {
    const [sexGroups, munGroups, recentRegs] = await Promise.all([
      prisma.person.groupBy({
        by: ['sex'],
        _count: { id: true },
        where: {
          registrations: {
            some: { eventId: selectedEvent.id },
          },
        },
      }),
      prisma.person.groupBy({
        by: ['municipality'],
        _count: { id: true },
        where: {
          municipality: { not: null },
          registrations: {
            some: { eventId: selectedEvent.id },
          },
        },
        orderBy: { _count: { id: 'desc' } },
      }),
      prisma.registration.findMany({
        where: { eventId: selectedEvent.id },
        orderBy: [{ attendedAt: 'desc' }, { registeredAt: 'desc' }],
        take: 8,
        select: {
          id: true,
          eventId: true,
          status: true,
          registeredAt: true,
          attendedAt: true,
          person: {
            select: {
              firstName: true,
              lastName: true,
              documentType: true,
              documentNumber: true,
              municipality: true,
              additionalData: true,
            },
          },
        },
      }),
    ])

    for (const g of sexGroups) {
      const label = (g.sex || '').trim().toUpperCase()
      if (label === 'HOMBRE' || label === 'MASCULINO') menCount += g._count.id
      else if (label === 'MUJER' || label === 'FEMENINO') womenCount += g._count.id
      else if (label) otherSexCount += g._count.id
    }

    const validMuns = munGroups
      .filter((m) => m.municipality && m.municipality.trim() !== '')
      .map((m) => ({
        municipality: (m.municipality as string).trim(),
        count: m._count.id,
      }))

    municipalitiesCount = validMuns.length
    topMunicipalities = validMuns.slice(0, 6)
    recentRegistrations = recentRegs
  }

  const todayStr = new Intl.DateTimeFormat('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Bogota',
  }).format(new Date())

  const isAdmin = !session || session.role === 'ADMIN'

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.75rem',
        maxWidth: '1400px',
        margin: '0 auto',
        width: '100%',
      }}
    >
      {/* HERO BANNER INSTITUCIONAL */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 50%, #172554 100%)',
          borderRadius: '20px',
          padding: '2rem 2rem 1.85rem',
          color: '#FFFFFF',
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.22)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-90px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '480px',
            height: '280px',
            background:
              'radial-gradient(circle, rgba(37, 99, 235, 0.32) 0%, rgba(37, 99, 235, 0) 70%)',
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '1.1rem',
            position: 'relative',
            zIndex: 2,
          }}
        >
          {/* Logo + Title Block */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <div
              style={{
                width: '270px',
                maxWidth: '100%',
                height: '100px',
                borderRadius: '18px',
                backgroundColor: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '12px 22px',
                boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
                flexShrink: 0,
              }}
            >
              <img
                src="/logo.png"
                alt="Gobernación de Norte de Santander"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.55rem',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  backgroundColor: 'rgba(56, 189, 248, 0.15)',
                  color: '#38BDF8',
                  padding: '0.2rem 0.65rem',
                  borderRadius: '20px',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                }}
              >
                Gobernación de Norte de Santander
              </span>
              <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>•</span>
              <span style={{ fontSize: '0.76rem', color: '#CBD5E1', textTransform: 'capitalize' }}>
                {todayStr}
              </span>
              <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>•</span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: '#A7F3D0',
                  backgroundColor: 'rgba(16, 185, 129, 0.16)',
                  padding: '0.18rem 0.6rem',
                  borderRadius: '20px',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                }}
              >
                {events.length} evento{events.length === 1 ? '' : 's'} ({activeEventsCount} activo
                {activeEventsCount === 1 ? '' : 's'})
              </span>
            </div>

            <div>
              <h1
                style={{
                  fontSize: '1.8rem',
                  fontWeight: 900,
                  color: '#FFFFFF',
                  margin: 0,
                  letterSpacing: '-0.025em',
                }}
              >
                Panel de Control por Evento
              </h1>
              <p
                style={{
                  color: '#94A3B8',
                  fontSize: '0.88rem',
                  margin: '0.35rem auto 0',
                  maxWidth: '640px',
                  lineHeight: 1.45,
                }}
              >
                Selecciona un evento para consultar sus inscritos, asistencias, cobertura municipal y actividad de forma completamente independiente.
              </p>
            </div>
          </div>

          {/* Centered Quick Actions Menu */}
          {isAdmin && (
            <>
              <div
                style={{
                  width: '100%',
                  maxWidth: '640px',
                  height: '1px',
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0) 100%)',
                }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  width: '100%',
                }}
              >
                <Link
                  href="/admin/events/new"
                  className="btn btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    padding: '0.68rem 1.25rem',
                    backgroundColor: '#2563EB',
                    borderRadius: '12px',
                    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)',
                  }}
                >
                  <Plus size={17} />
                  Nuevo Evento
                </Link>

                <Link
                  href="/admin/users"
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.85rem',
                    padding: '0.68rem 1.1rem',
                    color: '#FFFFFF',
                    borderColor: 'rgba(255,255,255,0.22)',
                    backgroundColor: 'rgba(255,255,255,0.07)',
                    borderRadius: '12px',
                  }}
                >
                  <ShieldCheck size={16} color="#38BDF8" />
                  Lectores QR
                </Link>

                <Link
                  href="/admin/import"
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.85rem',
                    padding: '0.68rem 1.1rem',
                    color: '#FFFFFF',
                    borderColor: 'rgba(255,255,255,0.22)',
                    backgroundColor: 'rgba(255,255,255,0.07)',
                    borderRadius: '12px',
                  }}
                >
                  <Upload size={16} color="#10B981" />
                  Importar PILI
                </Link>

                <Link
                  href="/admin/settings"
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.85rem',
                    padding: '0.68rem 1.1rem',
                    color: '#FFFFFF',
                    borderColor: 'rgba(255,255,255,0.22)',
                    backgroundColor: 'rgba(255,255,255,0.07)',
                    borderRadius: '12px',
                  }}
                >
                  <Settings size={16} color="#F59E0B" />
                  Configuración
                </Link>
              </div>
            </>
          )}
        </div>
      </div>

      {/* EMPTY STATE IF NO EVENTS EXIST */}
      {!selectedEvent ? (
        <div
          className="card"
          style={{
            padding: '3.5rem 2rem',
            textAlign: 'center',
            color: '#64748B',
            borderRadius: '18px',
            border: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
          }}
        >
          <Calendar size={52} color="#CBD5E1" style={{ margin: '0 auto 1rem' }} />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1E293B', marginBottom: '0.5rem' }}>
            Aún no hay eventos creados
          </h2>
          <p style={{ fontSize: '0.9rem', marginBottom: '1.5rem', maxWidth: '460px', margin: '0 auto 1.5rem' }}>
            Crea tu primer evento institucional para generar el código QR de inscripción y monitorear su asistencia en tiempo real.
          </p>
          <Link
            href="/admin/events/new"
            className="btn btn-primary"
            style={{ padding: '0.7rem 1.4rem', fontSize: '0.95rem', fontWeight: 700 }}
          >
            <Plus size={18} style={{ marginRight: '0.4rem' }} />
            Crear Primer Evento
          </Link>
        </div>
      ) : (
        <>
          {/* SELECTOR DE EVENTO */}
          <div
            className="card"
            style={{
              padding: '1.15rem 1.35rem',
              borderRadius: '16px',
              border: '1px solid #E2E8F0',
              backgroundColor: '#FFFFFF',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
              boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Layers size={18} color="#2563EB" />
                <strong style={{ fontSize: '0.95rem', color: '#0F172A' }}>
                  Eventos disponibles
                </strong>
                <span style={{ fontSize: '0.78rem', color: '#64748B' }}>
                  (haz clic en un evento para ver solo sus cifras)
                </span>
              </div>

              {events.length > 1 && (
                <DashboardEventSelect
                  events={events.map((e) => ({
                    id: e.id,
                    name: e.name,
                    status: e.status,
                    startDate: e.startDate.toISOString(),
                    totalRegistrations: e.totalRegistrations,
                    attendedCount: e.attendedCount,
                  }))}
                  selectedEventId={selectedEvent.id}
                />
              )}
            </div>

            {/* Event Tabs / Pills */}
            <div
              style={{
                display: 'flex',
                gap: '0.65rem',
                flexWrap: 'wrap',
              }}
            >
              {events.map((ev) => {
                const isSelected = ev.id === selectedEvent.id
                const st = getStatusStyle(ev.status)

                return (
                  <Link
                    key={ev.id}
                    href={`/admin?eventId=${ev.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.6rem 0.95rem',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #2563EB' : '1px solid #E2E8F0',
                      backgroundColor: isSelected ? '#EFF6FF' : '#F8FAFC',
                      color: isSelected ? '#1E3A8A' : '#334155',
                      textDecoration: 'none',
                      transition: 'all 0.15s ease',
                      boxShadow: isSelected ? '0 2px 8px rgba(37, 99, 235, 0.14)' : 'none',
                      maxWidth: '100%',
                    }}
                  >
                    <span
                      style={{
                        width: '9px',
                        height: '9px',
                        borderRadius: '50%',
                        backgroundColor: st.dot,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.86rem',
                          fontWeight: isSelected ? 800 : 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: '280px',
                        }}
                      >
                        {ev.name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: isSelected ? '#1D4ED8' : '#64748B' }}>
                        {formatShortDate(ev.startDate)} • {ev.attendedCount}/{ev.totalRegistrations} asist.
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>

          {/* PANEL EXCLUSIVO DEL EVENTO SELECCIONADO */}
          <div
            style={{
              backgroundColor: '#F8FAFC',
              borderRadius: '20px',
              padding: '1.5rem',
              border: '1.5px solid #BFDBFE',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.5rem',
              boxShadow: '0 6px 20px rgba(37, 99, 235, 0.06)',
            }}
          >
            {/* Selected Event Identity & Operational Bar */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: '1rem',
                paddingBottom: '1.15rem',
                borderBottom: '1px solid #DBEAFE',
              }}
            >
              <div style={{ flex: 1, minWidth: '260px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    marginBottom: '0.4rem',
                  }}
                >
                  {(() => {
                    const st = getStatusStyle(selectedEvent.status)
                    return (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '0.2rem 0.65rem',
                          borderRadius: '999px',
                          backgroundColor: st.bg,
                          color: st.color,
                          border: `1px solid ${st.border}`,
                        }}
                      >
                        <span
                          style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            backgroundColor: st.dot,
                          }}
                        />
                        {selectedEvent.status}
                      </span>
                    )
                  })()}
                  <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
                    📅 {formatShortDate(selectedEvent.startDate)}
                    {selectedEvent.endDate &&
                      formatShortDate(selectedEvent.endDate) !==
                      formatShortDate(selectedEvent.startDate)
                      ? ` — ${formatShortDate(selectedEvent.endDate)}`
                      : ''}
                  </span>
                  {selectedEvent.location && (
                    <span
                      style={{
                        fontSize: '0.8rem',
                        color: '#475569',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <MapPin size={14} color="#2563EB" />
                      {selectedEvent.location}
                    </span>
                  )}
                </div>

                <h2
                  style={{
                    fontSize: '1.45rem',
                    fontWeight: 900,
                    color: '#0F172A',
                    margin: 0,
                    lineHeight: 1.25,
                  }}
                >
                  {selectedEvent.name}
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                  Todas las estadísticas, municipios y registros mostrados en este bloque pertenecen exclusivamente a este evento.
                </p>
              </div>

              {/* Event Quick Action Buttons */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <Link
                  href={`/admin/events/${selectedEvent.id}`}
                  className="btn btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    padding: '0.55rem 1rem',
                    borderRadius: '10px',
                  }}
                >
                  <Users size={15} /> Participantes
                </Link>

                <Link
                  href={`/admin/events/${selectedEvent.id}/scanner`}
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    padding: '0.55rem 0.95rem',
                    borderRadius: '10px',
                    backgroundColor: '#ECFDF5',
                    borderColor: '#A7F3D0',
                    color: '#047857',
                  }}
                >
                  <QrCode size={15} /> Escáner Puerta
                </Link>

                <Link
                  href={`/event/${selectedEvent.id}/register?mode=onsite`}
                  target="_blank"
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    padding: '0.55rem 0.9rem',
                    borderRadius: '10px',
                    backgroundColor: '#FFFFFF',
                    borderColor: '#93C5FD',
                    color: '#1D4ED8',
                  }}
                >
                  <Printer size={15} /> En Sitio
                </Link>

                <Link
                  href={`/event/${selectedEvent.id}/qr`}
                  target="_blank"
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    padding: '0.55rem 0.9rem',
                    borderRadius: '10px',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <QrCode size={15} color="#2563EB" /> Afiche QR
                </Link>

                <Link
                  href={`/admin/events/${selectedEvent.id}/report`}
                  className="btn btn-outline"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    padding: '0.55rem 0.9rem',
                    borderRadius: '10px',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <BarChart3 size={15} color="#6366F1" /> Reporte
                </Link>

                {isAdmin && (
                  <Link
                    href={`/admin/events/${selectedEvent.id}/edit`}
                    className="btn btn-outline"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      padding: '0.55rem 0.85rem',
                      borderRadius: '10px',
                      backgroundColor: '#FFFFFF',
                    }}
                  >
                    <Edit3 size={14} color="#475569" /> Editar
                  </Link>
                )}
              </div>
            </div>

            {/* 4 KPI CARDS — STRICTLY FOR SELECTED EVENT */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))',
                gap: '1rem',
              }}
            >
              {/* KPI 1: Inscritos del evento */}
              <div
                className="card"
                style={{
                  padding: '1.3rem',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  borderTop: '4px solid #2563EB',
                  backgroundColor: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        color: '#64748B',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                      }}
                    >
                      Inscritos del Evento
                    </span>
                    <div style={{ backgroundColor: '#EFF6FF', padding: '0.45rem', borderRadius: '10px' }}>
                      <Users size={18} color="#2563EB" />
                    </div>
                  </div>
                  <div style={{ fontSize: '2.25rem', fontWeight: 900, color: '#0F172A', lineHeight: 1 }}>
                    {selectedEvent.totalRegistrations.toLocaleString('es-CO')}
                    {selectedEvent.capacity ? (
                      <span style={{ fontSize: '1rem', fontWeight: 600, color: '#64748B' }}>
                        {' '}
                        / {selectedEvent.capacity.toLocaleString('es-CO')}
                      </span>
                    ) : null}
                  </div>
                  <span style={{ fontSize: '0.76rem', color: '#64748B', display: 'block', marginTop: '0.3rem' }}>
                    {selectedEvent.capacity ? 'Registros frente al cupo máximo' : 'Registros en pre-registro y sitio'}
                  </span>
                </div>
                <div
                  style={{
                    marginTop: '1rem',
                    paddingTop: '0.65rem',
                    borderTop: '1px solid #F1F5F9',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <Clock size={14} color="#2563EB" />
                  Pendientes por ingresar: <strong>{selectedEvent.pendingCount.toLocaleString('es-CO')}</strong>
                </div>
              </div>

              {/* KPI 2: Asistencias validadas */}
              <div
                className="card"
                style={{
                  padding: '1.3rem',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  borderTop: '4px solid #10B981',
                  backgroundColor: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        color: '#64748B',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                      }}
                    >
                      Asistencias Validadas
                    </span>
                    <div style={{ backgroundColor: '#ECFDF5', padding: '0.45rem', borderRadius: '10px' }}>
                      <CheckCircle2 size={18} color="#10B981" />
                    </div>
                  </div>
                  <div style={{ fontSize: '2.25rem', fontWeight: 900, color: '#047857', lineHeight: 1 }}>
                    {selectedEvent.attendedCount.toLocaleString('es-CO')}
                  </div>
                  <div
                    style={{
                      marginTop: '0.6rem',
                      width: '100%',
                      height: '7px',
                      backgroundColor: '#E2E8F0',
                      borderRadius: '999px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${selectedEvent.attendanceRate}%`,
                        height: '100%',
                        backgroundColor: selectedEvent.attendanceRate >= 50 ? '#10B981' : '#3B82F6',
                        borderRadius: '999px',
                      }}
                    />
                  </div>
                </div>
                <div
                  style={{
                    marginTop: '0.85rem',
                    paddingTop: '0.65rem',
                    borderTop: '1px solid #F1F5F9',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#059669',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <TrendingUp size={15} />
                  {selectedEvent.attendanceRate}% de efectividad en este evento
                </div>
              </div>

              {/* KPI 3: Género del evento */}
              <div
                className="card"
                style={{
                  padding: '1.3rem',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  borderTop: '4px solid #6366F1',
                  backgroundColor: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        color: '#64748B',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                      }}
                    >
                      Participación por Sexo
                    </span>
                    <div style={{ backgroundColor: '#EEF2FF', padding: '0.45rem', borderRadius: '10px' }}>
                      <UserCheck size={18} color="#6366F1" />
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '1rem', marginTop: '0.2rem' }}>
                    <div>
                      <span style={{ fontSize: '1.7rem', fontWeight: 900, color: '#2563EB', lineHeight: 1 }}>
                        {menCount.toLocaleString('es-CO')}
                      </span>
                      <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>
                        Hombres
                      </span>
                    </div>
                    <div>
                      <span style={{ fontSize: '1.7rem', fontWeight: 900, color: '#E11D48', lineHeight: 1 }}>
                        {womenCount.toLocaleString('es-CO')}
                      </span>
                      <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>
                        Mujeres
                      </span>
                    </div>
                    {otherSexCount > 0 && (
                      <div>
                        <span style={{ fontSize: '1.4rem', fontWeight: 800, color: '#7C3AED', lineHeight: 1 }}>
                          {otherSexCount.toLocaleString('es-CO')}
                        </span>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>
                          Otros
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <div
                  style={{
                    marginTop: '0.9rem',
                    paddingTop: '0.65rem',
                    borderTop: '1px solid #F1F5F9',
                    fontSize: '0.75rem',
                    color: '#64748B',
                    fontWeight: 600,
                  }}
                >
                  Caracterización exclusiva de este evento
                </div>
              </div>

              {/* KPI 4: Cobertura Territorial del evento */}
              <div
                className="card"
                style={{
                  padding: '1.3rem',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  borderTop: '4px solid #0284C7',
                  backgroundColor: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        color: '#64748B',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                      }}
                    >
                      Cobertura Municipal
                    </span>
                    <div style={{ backgroundColor: '#E0F2FE', padding: '0.45rem', borderRadius: '10px' }}>
                      <MapPin size={18} color="#0284C7" />
                    </div>
                  </div>
                  <div style={{ fontSize: '2.25rem', fontWeight: 900, color: '#0F172A', lineHeight: 1 }}>
                    {municipalitiesCount}
                  </div>
                  <span style={{ fontSize: '0.76rem', color: '#64748B', display: 'block', marginTop: '0.3rem' }}>
                    Municipio{municipalitiesCount === 1 ? '' : 's'} con participantes inscritos
                  </span>
                </div>
                <div
                  style={{
                    marginTop: '1rem',
                    paddingTop: '0.65rem',
                    borderTop: '1px solid #F1F5F9',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#0369A1',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {topMunicipalities[0]
                    ? `Mayor participación: ${topMunicipalities[0].municipality} (${topMunicipalities[0].count})`
                    : 'Sin datos territoriales aún'}
                </div>
              </div>
            </div>

            {/* TWO-COLUMN DETAILS STRICTLY FOR SELECTED EVENT */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '1.25rem',
                alignItems: 'start',
              }}
            >
              {/* Top Municipalities of THIS event */}
              <div
                className="card"
                style={{
                  padding: '1.35rem',
                  borderRadius: '16px',
                  border: '1px solid #E2E8F0',
                  backgroundColor: '#FFFFFF',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '1rem',
                    gap: '0.5rem',
                  }}
                >
                  <h3
                    style={{
                      fontSize: '1.02rem',
                      fontWeight: 800,
                      color: '#1E293B',
                      margin: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                    }}
                  >
                    <MapPin size={18} color="#2563EB" /> Top Municipios de este Evento
                  </h3>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: '#1D4ED8',
                      backgroundColor: '#EFF6FF',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '12px',
                    }}
                  >
                    {municipalitiesCount} total
                  </span>
                </div>

                {topMunicipalities.length === 0 ? (
                  <p style={{ fontSize: '0.84rem', color: '#64748B', margin: 0, padding: '1rem 0' }}>
                    Aún no hay participantes con municipio registrado en este evento.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    {topMunicipalities.map((item, idx) => {
                      const maxCount = topMunicipalities[0]?.count || 1
                      const barPct = Math.round((item.count / maxCount) * 100)
                      const sharePct =
                        selectedEvent.totalRegistrations > 0
                          ? Math.round((item.count / selectedEvent.totalRegistrations) * 100)
                          : 0

                      return (
                        <div key={item.municipality}>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: '0.83rem',
                              marginBottom: '0.25rem',
                              gap: '0.5rem',
                            }}
                          >
                            <span style={{ fontWeight: 700, color: '#334155' }}>
                              {idx + 1}. {item.municipality}
                            </span>
                            <span style={{ color: '#2563EB', fontWeight: 700 }}>
                              {item.count.toLocaleString('es-CO')}{' '}
                              <span style={{ color: '#94A3B8', fontWeight: 600 }}>({sharePct}%)</span>
                            </span>
                          </div>
                          <div
                            style={{
                              width: '100%',
                              height: '7px',
                              backgroundColor: '#F1F5F9',
                              borderRadius: '999px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${barPct}%`,
                                height: '100%',
                                backgroundColor: '#3B82F6',
                                borderRadius: '999px',
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Recent Activity of THIS event */}
              <div
                className="card"
                style={{
                  padding: '1.35rem',
                  borderRadius: '16px',
                  border: '1px solid #E2E8F0',
                  backgroundColor: '#FFFFFF',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '1rem',
                    gap: '0.5rem',
                  }}
                >
                  <h3
                    style={{
                      fontSize: '1.02rem',
                      fontWeight: 800,
                      color: '#1E293B',
                      margin: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                    }}
                  >
                    <Award size={18} color="#10B981" /> Actividad Reciente de este Evento
                  </h3>
                  <Link
                    href={`/admin/events/${selectedEvent.id}`}
                    style={{
                      fontSize: '0.78rem',
                      color: '#2563EB',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      textDecoration: 'none',
                    }}
                  >
                    Ver todos <ChevronRight size={14} />
                  </Link>
                </div>

                {recentRegistrations.length === 0 ? (
                  <p style={{ color: '#64748B', fontSize: '0.84rem', textAlign: 'center', padding: '1.5rem 0', margin: 0 }}>
                    Este evento aún no tiene inscritos registrados.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {recentRegistrations.map((reg) => {
                      let photoUrl: string | null = null
                      try {
                        const add = getEventAdditionalData(reg.person.additionalData, reg.eventId)
                        photoUrl = add.fotoIngreso || add.foto || null
                      } catch { }

                      const isAttended = reg.status === 'ASISTIO'
                      const activityDate = reg.attendedAt || reg.registeredAt

                      return (
                        <div
                          key={reg.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            paddingBottom: '0.7rem',
                            borderBottom: '1px solid #F1F5F9',
                          }}
                        >
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt="Foto asistente"
                              style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '10px',
                                objectFit: 'cover',
                                border: '1.5px solid #CBD5E1',
                                flexShrink: 0,
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '10px',
                                backgroundColor: isAttended ? '#DCFCE7' : '#EFF6FF',
                                color: isAttended ? '#15803D' : '#1D4ED8',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 800,
                                fontSize: '0.88rem',
                                flexShrink: 0,
                              }}
                            >
                              {reg.person.firstName?.[0] || 'A'}
                            </div>
                          )}

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 800,
                                fontSize: '0.86rem',
                                color: '#0F172A',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {reg.person.firstName} {reg.person.lastName}
                            </div>
                            <div
                              style={{
                                fontSize: '0.74rem',
                                color: '#64748B',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {reg.person.documentType} {reg.person.documentNumber} •{' '}
                              {reg.person.municipality || 'Sin municipio'}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: '#94A3B8' }}>
                              {formatTimeStamp(activityDate)}
                            </div>
                          </div>

                          <span
                            style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '12px',
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              backgroundColor: isAttended ? '#DCFCE7' : '#DBEAFE',
                              color: isAttended ? '#15803D' : '#1E40AF',
                              border: `1px solid ${isAttended ? '#BBF7D0' : '#BFDBFE'}`,
                              flexShrink: 0,
                            }}
                          >
                            {reg.status}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* DIRECTORIO INDEPENDIENTE DE TODOS LOS EVENTOS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: '1.2rem',
                    fontWeight: 800,
                    color: '#1E293B',
                    margin: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <Calendar size={20} color="#2563EB" />
                  Resumen Individual de Cada Evento
                </h2>
                <span style={{ fontSize: '0.8rem', color: '#64748B' }}>
                  Cada tarjeta muestra únicamente las métricas propias de su evento
                </span>
              </div>

              <Link
                href="/admin/events"
                style={{
                  fontSize: '0.84rem',
                  color: '#2563EB',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  textDecoration: 'none',
                }}
              >
                Administrar tabla de eventos ({events.length}) <ChevronRight size={16} />
              </Link>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                gap: '1.1rem',
              }}
            >
              {events.map((event) => {
                const isSelected = event.id === selectedEvent.id
                const st = getStatusStyle(event.status)

                return (
                  <div
                    key={event.id}
                    className="card"
                    style={{
                      padding: '1.35rem',
                      borderRadius: '16px',
                      border: isSelected ? '2px solid #2563EB' : '1px solid #E2E8F0',
                      backgroundColor: '#FFFFFF',
                      boxShadow: isSelected
                        ? '0 4px 16px rgba(37, 99, 235, 0.1)'
                        : '0 2px 8px rgba(0, 0, 0, 0.03)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '1rem',
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '0.75rem',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.45rem',
                              flexWrap: 'wrap',
                              marginBottom: '0.3rem',
                            }}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                padding: '0.16rem 0.55rem',
                                borderRadius: '999px',
                                backgroundColor: st.bg,
                                color: st.color,
                                border: `1px solid ${st.border}`,
                              }}
                            >
                              <span
                                style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  backgroundColor: st.dot,
                                }}
                              />
                              {event.status}
                            </span>

                            {isSelected && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '0.16rem 0.55rem',
                                  borderRadius: '999px',
                                  backgroundColor: '#DBEAFE',
                                  color: '#1D4ED8',
                                }}
                              >
                                Viendo arriba
                              </span>
                            )}
                          </div>

                          <Link
                            href={`/admin?eventId=${event.id}`}
                            style={{
                              fontSize: '1.05rem',
                              fontWeight: 800,
                              color: '#0F172A',
                              textDecoration: 'none',
                              lineHeight: 1.3,
                              display: 'block',
                            }}
                          >
                            {event.name}
                          </Link>

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '0.6rem',
                              marginTop: '0.3rem',
                              color: '#64748B',
                              fontSize: '0.76rem',
                            }}
                          >
                            <span>📅 {formatShortDate(event.startDate)}</span>
                            {event.location && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                                <MapPin size={12} color="#2563EB" /> {event.location}
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          style={{
                            backgroundColor: '#F8FAFC',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '10px',
                            border: '1px solid #E2E8F0',
                            textAlign: 'right',
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              display: 'block',
                              fontSize: '1.2rem',
                              fontWeight: 800,
                              color: '#0F172A',
                              lineHeight: 1,
                            }}
                          >
                            {event.totalRegistrations.toLocaleString('es-CO')}
                          </span>
                          <span style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: 600 }}>
                            Inscritos
                          </span>
                        </div>
                      </div>

                      {/* Event Progress Bar */}
                      <div
                        style={{
                          backgroundColor: '#F8FAFC',
                          padding: '0.65rem 0.85rem',
                          borderRadius: '10px',
                          border: '1px solid #F1F5F9',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '0.78rem',
                            marginBottom: '0.3rem',
                            color: '#334155',
                          }}
                        >
                          <span>
                            Asistencias: <strong>{event.attendedCount.toLocaleString('es-CO')}</strong> de{' '}
                            <strong>{event.totalRegistrations.toLocaleString('es-CO')}</strong>
                          </span>
                          <strong
                            style={{
                              color: event.attendanceRate >= 50 ? '#059669' : '#2563EB',
                            }}
                          >
                            {event.attendanceRate}%
                          </strong>
                        </div>
                        <div
                          style={{
                            width: '100%',
                            height: '7px',
                            backgroundColor: '#E2E8F0',
                            borderRadius: '999px',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${event.attendanceRate}%`,
                              height: '100%',
                              backgroundColor: event.attendanceRate >= 50 ? '#10B981' : '#3B82F6',
                              borderRadius: '999px',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Card Shortcuts */}
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.45rem',
                        flexWrap: 'wrap',
                        borderTop: '1px solid #F1F5F9',
                        paddingTop: '0.8rem',
                      }}
                    >
                      {!isSelected && (
                        <Link
                          href={`/admin?eventId=${event.id}`}
                          className="btn btn-primary"
                          style={{
                            padding: '0.45rem 0.85rem',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                          }}
                        >
                          <Eye size={13} /> Ver resumen
                        </Link>
                      )}

                      <Link
                        href={`/admin/events/${event.id}`}
                        className="btn btn-outline"
                        style={{
                          padding: '0.45rem 0.75rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          borderRadius: '8px',
                        }}
                      >
                        Participantes
                      </Link>

                      <Link
                        href={`/admin/events/${event.id}/scanner`}
                        className="btn btn-outline"
                        style={{
                          padding: '0.45rem 0.75rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          borderRadius: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                        }}
                      >
                        <QrCode size={13} color="#059669" /> Escáner
                      </Link>

                      <Link
                        href={`/admin/events/${event.id}/report`}
                        className="btn btn-outline"
                        style={{
                          padding: '0.45rem 0.75rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          borderRadius: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                        }}
                      >
                        <BarChart3 size={13} color="#6366F1" /> Reporte
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
