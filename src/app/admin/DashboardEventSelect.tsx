'use client'

import { useRouter } from 'next/navigation'
import { Calendar } from 'lucide-react'

export interface EventOption {
  id: string
  name: string
  status: string
  startDate: string
  totalRegistrations: number
  attendedCount: number
}

export default function DashboardEventSelect({
  events,
  selectedEventId,
}: {
  events: EventOption[]
  selectedEventId: string
}) {
  const router = useRouter()

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
      <label
        htmlFor="dashboard-event-select"
        style={{
          fontSize: '0.8rem',
          fontWeight: 700,
          color: '#475569',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
        }}
      >
        <Calendar size={15} color="#2563EB" />
        Cambiar evento:
      </label>
      <select
        id="dashboard-event-select"
        value={selectedEventId}
        onChange={(e) => {
          const nextId = e.target.value
          if (nextId) {
            router.push(`/admin?eventId=${encodeURIComponent(nextId)}`)
          }
        }}
        style={{
          padding: '0.45rem 0.85rem',
          borderRadius: '10px',
          border: '1.5px solid #CBD5E1',
          backgroundColor: '#FFFFFF',
          color: '#0F172A',
          fontSize: '0.85rem',
          fontWeight: 600,
          cursor: 'pointer',
          minWidth: '240px',
          maxWidth: '100%',
        }}
      >
        {events.map((ev) => (
          <option key={ev.id} value={ev.id}>
            [{ev.status}] {ev.name} ({ev.attendedCount}/{ev.totalRegistrations})
          </option>
        ))}
      </select>
    </div>
  )
}
