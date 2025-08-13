export interface Customer {
  id: string
  firstName: string
  lastName: string
  email?: string | null
  phone?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  zipCode?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
  vehicles?: Vehicle[]
  _count?: {
    appointments: number
    invoices: number
  }
}

export interface Vehicle {
  id: string
  make: string
  model: string
  year: number
  vin?: string | null
  licensePlate?: string | null
  color?: string | null
  mileage?: number | null
  customerId: string
  notes?: string | null
  createdAt: string
  updatedAt: string
  customer?: Customer
}

export interface Service {
  id: string
  name: string
  description?: string | null
  price: number
  duration: number
  category: ServiceCategory
  isActive: boolean
  createdAt: string
  updatedAt: string
  technicianId?: string | null
  technician?: {
    id: string
    name: string
    email: string
  } | null
  _count?: {
    appointments: number
  }
}

export interface Appointment {
  id: string
  customerId: string
  vehicleId: string
  status: AppointmentStatus
  scheduledAt: string
  completedAt?: string | null
  totalPrice?: number | null
  notes?: string | null
  createdAt: string
  updatedAt: string
  customer?: Customer
  vehicle?: Vehicle
  services?: VehicleService[]
}

export interface VehicleService {
  id: string
  appointmentId: string
  serviceId: string
  vehicleId: string
  price: number
  status: ServiceStatus
  notes?: string | null
  createdAt: string
  updatedAt: string
  service?: Service
}

export interface Invoice {
  id: string
  invoiceNumber: string
  customerId: string
  appointmentId?: string | null
  amount: number
  status: InvoiceStatus
  issuedAt: string
  paidAt?: string | null
  paymentMethod?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
}

export enum UserRole {
  ADMIN = "ADMIN",
  MANAGER = "MANAGER",
  STAFF = "STAFF",
  MECHANIC = "MECHANIC"
}

export enum ServiceCategory {
  OIL_CHANGE = "OIL_CHANGE",
  TIRE_SERVICE = "TIRE_SERVICE",
  BRAKE_SERVICE = "BRAKE_SERVICE",
  ENGINE_SERVICE = "ENGINE_SERVICE",
  TRANSMISSION = "TRANSMISSION",
  ELECTRICAL = "ELECTRICAL",
  AC_SERVICE = "AC_SERVICE",
  INSPECTION = "INSPECTION",
  MAINTENANCE = "MAINTENANCE",
  REPAIR = "REPAIR",
  OTHER = "OTHER"
}

export enum AppointmentStatus {
  SCHEDULED = "SCHEDULED",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  NO_SHOW = "NO_SHOW"
}

export enum ServiceStatus {
  PENDING = "PENDING",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED"
}

export enum InvoiceStatus {
  PENDING = "PENDING",
  PAID = "PAID",
  OVERDUE = "OVERDUE",
  CANCELLED = "CANCELLED"
}