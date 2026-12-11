import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getEventAdditionalData } from '@/lib/event-data'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const docType = searchParams.get('type')?.trim()
  const docNumber = searchParams.get('number')?.trim().toUpperCase()
  const eventId = searchParams.get('eventId')?.trim()
  const mode = searchParams.get('mode') || 'public'

  if (!docType || !docNumber || !eventId) {
    return NextResponse.json({ error: 'Faltan parámetros' }, { status: 400 })
  }

  try {
    const person = await prisma.person.findUnique({
      where: {
        documentType_documentNumber: {
          documentType: docType,
          documentNumber: docNumber
        }
      }
    })

    if (!person) {
      return NextResponse.json({ person: null, alreadyRegistered: false })
    }

    // Check ONLY whether this person is already registered in THIS specific event
    const registration = await prisma.registration.findUnique({
      where: {
        eventId_personId: {
          eventId,
          personId: person.id
        }
      }
    })

    if (registration) {
      // Only return person details for onsite operators validating an existing registration in THIS event
      if (mode === 'onsite') {
        const scopedAdditionalData = JSON.stringify(
          getEventAdditionalData(person.additionalData, eventId)
        )
        return NextResponse.json({
          person: {
            ...person,
            additionalData: scopedAdditionalData
          },
          alreadyRegistered: true,
          registrationId: registration.id,
          registrationStatus: registration.status
        })
      }

      // Public form: block duplicate registration in this event without leaking private fields
      return NextResponse.json({
        person: null,
        alreadyRegistered: true,
        registrationId: registration.id,
        registrationStatus: registration.status
      })
    }

    // Person exists only in OTHER events: each event is 100% independent — do NOT drag data from other events!
    return NextResponse.json({
      person: null,
      alreadyRegistered: false
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
