import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { z } from 'zod'

const serviceSchema = z.object({
  name: z.string().min(1, 'Service name is required'),
  description: z.string().optional(),
  price: z.number().min(0, 'Price must be positive'),
  duration: z.number().min(1, 'Duration must be at least 1 minute'),
  category: z.enum(['OIL_CHANGE', 'TIRE_SERVICE', 'BRAKE_SERVICE', 'ENGINE_SERVICE', 'TRANSMISSION', 'ELECTRICAL', 'AC_SERVICE', 'INSPECTION', 'MAINTENANCE', 'REPAIR', 'OTHER']),
  isActive: z.boolean().default(true),
  technicianId: z.string().nullable().optional(),
})

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const service = await db.service.findUnique({
      where: { id: params.id },
      include: {
        technician: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        appointments: {
          include: {
            customer: true,
            vehicle: true,
          },
        },
      },
    })

    if (!service) {
      return NextResponse.json(
        { error: 'Service not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(service)
  } catch (error) {
    console.error('Error fetching service:', error)
    return NextResponse.json(
      { error: 'Failed to fetch service' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json()
    const validatedData = serviceSchema.parse(body)

    // Check if service with same name already exists (excluding current service)
    const existingService = await db.service.findFirst({
      where: {
        name: { equals: validatedData.name },
        NOT: { id: params.id },
      },
    })
    if (existingService) {
      return NextResponse.json(
        { error: 'Service with this name already exists' },
        { status: 400 }
      )
    }

    // Verify technician exists if provided
    if (validatedData.technicianId) {
      const technician = await db.user.findUnique({
        where: { id: validatedData.technicianId },
      })
      if (!technician) {
        return NextResponse.json(
          { error: 'Technician not found' },
          { status: 400 }
        )
      }
    }

    const service = await db.service.update({
      where: { id: params.id },
      data: validatedData,
      include: {
        technician: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        appointments: {
          include: {
            customer: true,
            vehicle: true,
          },
        },
      },
    })

    return NextResponse.json(service)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }
    console.error('Error updating service:', error)
    return NextResponse.json(
      { error: 'Failed to update service' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Check if service has any appointments
    const appointmentCount = await db.vehicleService.count({
      where: { serviceId: params.id },
    })

    if (appointmentCount > 0) {
      return NextResponse.json(
        { error: 'Cannot delete service that has existing appointments' },
        { status: 400 }
      )
    }

    await db.service.delete({
      where: { id: params.id },
    })

    return NextResponse.json({ message: 'Service deleted successfully' })
  } catch (error) {
    console.error('Error deleting service:', error)
    return NextResponse.json(
      { error: 'Failed to delete service' },
      { status: 500 }
    )
  }
}