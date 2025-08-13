import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { z } from 'zod'

const vehicleSchema = z.object({
  make: z.string().min(1, 'Make is required'),
  model: z.string().min(1, 'Model is required'),
  year: z.number().min(1900).max(new Date().getFullYear() + 1),
  vin: z.string().optional(),
  licensePlate: z.string().optional(),
  color: z.string().optional(),
  mileage: z.number().min(0).optional(),
  customerId: z.string().min(1, 'Customer is required'),
  notes: z.string().optional(),
})

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search')
    const customerId = searchParams.get('customerId')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const offset = (page - 1) * limit

    const where: any = {}
    
    if (search) {
      where.OR = [
        { make: { contains: search, mode: 'insensitive' as const } },
        { model: { contains: search, mode: 'insensitive' as const } },
        { vin: { contains: search, mode: 'insensitive' as const } },
        { licensePlate: { contains: search, mode: 'insensitive' as const } },
      ]
    }
    
    if (customerId) {
      where.customerId = customerId
    }

    const [vehicles, total] = await Promise.all([
      db.vehicle.findMany({
        where,
        include: {
          customer: true,
          _count: {
            select: {
              appointments: true,
              vehicleServices: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
      }),
      db.vehicle.count({ where }),
    ])

    return NextResponse.json({
      vehicles,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Error fetching vehicles:', error)
    return NextResponse.json(
      { error: 'Failed to fetch vehicles' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const validatedData = vehicleSchema.parse(body)

    // Check if VIN already exists
    if (validatedData.vin) {
      const existingVehicle = await db.vehicle.findUnique({
        where: { vin: validatedData.vin },
      })
      if (existingVehicle) {
        return NextResponse.json(
          { error: 'Vehicle with this VIN already exists' },
          { status: 400 }
        )
      }
    }

    // Check if license plate already exists
    if (validatedData.licensePlate) {
      const existingVehicle = await db.vehicle.findUnique({
        where: { licensePlate: validatedData.licensePlate },
      })
      if (existingVehicle) {
        return NextResponse.json(
          { error: 'Vehicle with this license plate already exists' },
          { status: 400 }
        )
      }
    }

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

    const vehicle = await db.vehicle.create({
      data: {
        ...validatedData,
        vin: validatedData.vin || null,
        licensePlate: validatedData.licensePlate || null,
        color: validatedData.color || null,
        mileage: validatedData.mileage || null,
        notes: validatedData.notes || null,
      },
      include: {
        customer: true,
        _count: {
          select: {
            appointments: true,
            vehicleServices: true,
          },
        },
      },
    })

    return NextResponse.json(vehicle, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }
    console.error('Error creating vehicle:', error)
    return NextResponse.json(
      { error: 'Failed to create vehicle' },
      { status: 500 }
    )
  }
}