import prisma from '@/lib/prisma'
import { redirect } from 'next/navigation'
import QRPosterClient from './QRPosterClient'

export const instant = false

export default async function EventQRPosterPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const event = await prisma.event.findUnique({
    where: { id }
  })

  if (!event) {
    redirect('/')
  }

  return (
    <QRPosterClient
      eventId={event.id}
      eventName={event.name}
      eventDescription={event.description || ''}
      eventLocation={event.location || ''}
      eventStartDate={event.startDate ? event.startDate.toISOString() : null}
      eventEndDate={event.endDate ? event.endDate.toISOString() : null}
      eventStatus={event.status}
    />
  )
}
