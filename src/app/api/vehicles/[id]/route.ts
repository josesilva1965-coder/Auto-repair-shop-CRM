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

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const vehicle = await db.vehicle.findUnique({
      where: { id: params.id },
      include: {
        customer: true,
        appointments: {
          include: {
            services: {
              include: {
                service: true,
              },
            },
          },
        },
        vehicleServices: {
          include: {
            service: true,
            appointment: true,
          },
        },
        documents: true,
      },
    })

    if (!vehicle) {
      return NextResponse.json(
        { error: 'Vehicle not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(vehicle)
  } catch (error) {
    console.error('Error fetching vehicle:', error)
    return NextResponse.json(
      { error: 'Failed to fetch vehicle' },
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
    const validatedData = vehicleSchema.parse(body)

    // Check if VIN already exists for different vehicle
    if (validatedData.vin) {
      const existingVehicle = await db.vehicle.findFirst({
        where: {
          vin: validatedData.vin,
          NOT: { id: params.id },
        },
      })
      if (existingVehicle) {
        return NextResponse.json(
          { error: 'Vehicle with this VIN already exists' },
          { status: 400 }
        )
      }
    }

    // Check if license plate already exists for different vehicle
    if (validatedData.licensePlate) {
      const existingVehicle = await db.vehicle.findFirst({
        where: {
          licensePlate: validatedData.licensePlate,
          NOT: { id: params.id },
        },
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

    const vehicle = await db.vehicle.update({
      where: { id: params.id },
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
        appointments: {
          include: {
            services: {
              include: {
                service: true,
              },
            },
          },
        },
        vehicleServices: {
          include: {
            service: true,
            appointment: true,
          },
        },
        documents: true,
      },
    })

    return NextResponse.json(vehicle)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }
    console.error('Error updating vehicle:', error)
    return NextResponse.json(
      { error: 'Failed to update vehicle' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await db.vehicle.delete({
      where: { id: params.id },
    })

    return NextResponse.json({ message: 'Vehicle deleted successfully' })
  } catch (error) {
    console.error('Error deleting vehicle:', error)
    return NextResponse.json(
      { error: 'Failed to delete vehicle' },
      { status: 500 }
    )
  }
}