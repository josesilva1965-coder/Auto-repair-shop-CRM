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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search')
    const category = searchParams.get('category')
    const active = searchParams.get('active')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const offset = (page - 1) * limit

    const where: any = {}
    
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { description: { contains: search } },
      ]
    }
    
    if (category && category !== 'all') {
      where.category = category
    }
    
    if (active !== null && active !== undefined && active !== 'all') {
      where.isActive = active === 'true'
    }

    const [services, total] = await Promise.all([
      db.service.findMany({
        where,
        include: {
          technician: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              appointments: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
      }),
      db.service.count({ where }),
    ])

    return NextResponse.json({
      services,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Error fetching services:', error)
    return NextResponse.json(
      { error: 'Failed to fetch services' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const validatedData = serviceSchema.parse(body)

    // Check if service with same name already exists
    const existingService = await db.service.findFirst({
      where: {
        name: { equals: validatedData.name },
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

    const service = await db.service.create({
      data: validatedData,
      include: {
        technician: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            appointments: true,
          },
        },
      },
    })

    return NextResponse.json(service, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.errors },
        { status: 400 }
      )
    }
    console.error('Error creating service:', error)
    return NextResponse.json(
      { error: 'Failed to create service' },
      { status: 500 }
    )
  }
}