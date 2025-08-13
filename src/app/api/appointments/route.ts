import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { z } from 'zod'

const appointmentSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  vehicleId: z.string().min(1, 'Vehicle is required'),
  scheduledAt: z.string().min(1, 'Scheduled date is required'),
  technicianId: z.string().nullable().optional(),
  notes: z.string().optional(),
  services: z.array(z.object({
    serviceId: z.string(),
    price: z.number().min(0),
  })).optional(),
})

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search')
    const status = searchParams.get('status')
    const date = searchParams.get('date')
    const customerId = searchParams.get('customerId')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const offset = (page - 1) * limit

    const where: any = {}
    
    if (search) {
      where.OR = [
        { customer: { firstName: { contains: search, mode: 'insensitive' as const } } },
        { customer: { lastName: { contains: search, mode: 'insensitive' as const } } },
        { vehicle: { make: { contains: search, mode: 'insensitive' as const } } },
        { vehicle: { model: { contains: search, mode: 'insensitive' as const } } },
        { notes: { contains: search, mode: 'insensitive' as const } },
      ]
    }
    
    if (status && status !== 'all') {
      where.status = status
    }
    
    if (date) {
      const startDate = new Date(date)
      const endDate = new Date(date)
      endDate.setDate(endDate.getDate() + 1)
      where.scheduledAt = {
        gte: startDate,
        lt: endDate,
      }
    }
    
    if (customerId) {
      where.customerId = customerId
    }

    const [appointments, total] = await Promise.all([
      db.appointment.findMany({
        where,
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
        orderBy: { scheduledAt: 'asc' },
        skip: offset,
        take: limit,
      }),
      db.appointment.count({ where }),
    ])

    return NextResponse.json({
      appointments,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Error fetching appointments:', error)
    return NextResponse.json(
      { error: 'Failed to fetch appointments' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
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

    // Check for overlapping appointments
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
      },
    })

    if (overlappingAppointment) {
      return NextResponse.json(
        { error: 'Time slot is already booked' },
        { status: 400 }
      )
    }

    // Create appointment with services
    const appointmentData: any = {
      customerId: validatedData.customerId,
      vehicleId: validatedData.vehicleId,
      scheduledAt,
      technicianId: validatedData.technicianId || null,
      notes: validatedData.notes || null,
      status: 'SCHEDULED',
    }

    const appointment = await db.appointment.create({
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

    // Add services if provided
    if (validatedData.services && validatedData.services.length > 0) {
      const serviceData = validatedData.services.map((service: any) => ({
        appointmentId: appointment.id,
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
        where: { id: appointment.id },
        data: { totalPrice },
      })
    }

    // Fetch the complete appointment with services
    const completeAppointment = await db.appointment.findUnique({
      where: { id: appointment.id },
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

    return NextResponse.json(completeAppointment, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }
    console.error('Error creating appointment:', error)
    return NextResponse.json(
      { error: 'Failed to create appointment' },
      { status: 500 }
    )
  }
}