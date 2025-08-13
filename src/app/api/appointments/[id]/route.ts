import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { z } from 'zod'

const appointmentSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  vehicleId: z.string().min(1, 'Vehicle is required'),
  scheduledAt: z.string().min(1, 'Scheduled date is required'),
  technicianId: z.string().nullable().optional(),
  notes: z.string().optional(),
  status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
  services: z.array(z.object({
    serviceId: z.string(),
    price: z.number().min(0),
  })).optional(),
})

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const appointment = await db.appointment.findUnique({
      where: { id: params.id },
      include: {
        customer: true,
        vehicle: true,
        technician: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        services: {
          include: {
            service: true,
          },
        },
        invoice: true,
      },
    })

    if (!appointment) {
      return NextResponse.json(
        { error: 'Appointment not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(appointment)
  } catch (error) {
    console.error('Error fetching appointment:', error)
    return NextResponse.json(
      { error: 'Failed to fetch appointment' },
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
    const validatedData = appointmentSchema.parse(body)

    // Verify customer exists
    const customer = await db.customer.findUnique({
      where: { id: validatedData.customerId },
    })
    if (!customer) {
      return NextResponse.json(
        { error: 'Customer not found' },
        { status: 400 }
      )
    }

    // Verify vehicle exists and belongs to customer
    const vehicle = await db.vehicle.findFirst({
      where: {
        id: validatedData.vehicleId,
        customerId: validatedData.customerId,
      },
    })
    if (!vehicle) {
      return NextResponse.json(
        { error: 'Vehicle not found or does not belong to customer' },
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

    // Check for overlapping appointments (excluding current appointment)
    const scheduledAt = new Date(validatedData.scheduledAt)
    const endTime = new Date(scheduledAt.getTime() + 60 * 60 * 1000) // Default 1 hour

    const overlappingAppointment = await db.appointment.findFirst({
      where: {
        OR: [
          {
            AND: [
              { scheduledAt: { lte: scheduledAt } },
              { scheduledAt: { gte: new Date(scheduledAt.getTime() - 60 * 60 * 1000) } },
            ],
          },
          {
            AND: [
              { scheduledAt: { lte: endTime } },
              { scheduledAt: { gte: scheduledAt } },
            ],
          },
        ],
        status: {
          in: ['SCHEDULED', 'IN_PROGRESS'],
        },
        NOT: { id: params.id },
      },
    })

    if (overlappingAppointment) {
      return NextResponse.json(
        { error: 'Time slot is already booked' },
        { status: 400 }
      )
    }

    // Update appointment
    const appointmentData: any = {
      customerId: validatedData.customerId,
      vehicleId: validatedData.vehicleId,
      scheduledAt,
      technicianId: validatedData.technicianId || null,
      notes: validatedData.notes || null,
    }

    if (validatedData.status) {
      appointmentData.status = validatedData.status
      if (validatedData.status === 'COMPLETED') {
        appointmentData.completedAt = new Date()
      }
    }

    const appointment = await db.appointment.update({
      where: { id: params.id },
      data: appointmentData,
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            licensePlate: true,
          },
        },
        technician: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    })

    // Update services if provided
    if (validatedData.services && validatedData.services.length > 0) {
      // Remove existing services
      await db.vehicleService.deleteMany({
        where: { appointmentId: params.id },
      })

      // Add new services
      const serviceData = validatedData.services.map((service: any) => ({
        appointmentId: params.id,
        serviceId: service.serviceId,
        vehicleId: validatedData.vehicleId,
        price: service.price,
        status: 'PENDING',
      }))

      await db.vehicleService.createMany({
        data: serviceData,
      })

      // Calculate total price
      const totalPrice = validatedData.services.reduce((sum: number, service: any) => sum + service.price, 0)
      await db.appointment.update({
        where: { id: params.id },
        data: { totalPrice },
      })
    }

    // Fetch the complete appointment with services
    const completeAppointment = await db.appointment.findUnique({
      where: { id: params.id },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            licensePlate: true,
          },
        },
        technician: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        services: {
          include: {
            service: {
              select: {
                id: true,
                name: true,
                price: true,
                duration: true,
              },
            },
          },
        },
      },
    })

    return NextResponse.json(completeAppointment)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }
    console.error('Error updating appointment:', error)
    return NextResponse.json(
      { error: 'Failed to update appointment' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Check if appointment has an invoice
    const appointment = await db.appointment.findUnique({
      where: { id: params.id },
      include: { invoice: true },
    })

    if (appointment?.invoice) {
      return NextResponse.json(
        { error: 'Cannot delete appointment that has an invoice' },
        { status: 400 }
      )
    }

    // Delete associated services first
    await db.vehicleService.deleteMany({
      where: { appointmentId: params.id },
    })

    await db.appointment.delete({
      where: { id: params.id },
    })

    return NextResponse.json({ message: 'Appointment deleted successfully' })
  } catch (error) {
    console.error('Error deleting appointment:', error)
    return NextResponse.json(
      { error: 'Failed to delete appointment' },
      { status: 500 }
    )
  }
}