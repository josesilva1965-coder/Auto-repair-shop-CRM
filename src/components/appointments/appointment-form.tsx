"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Plus, Trash2, Clock, DollarSign } from "lucide-react"
import { Appointment, Customer, Vehicle, Service, AppointmentStatus } from "@/types"

const appointmentSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  vehicleId: z.string().min(1, "Vehicle is required"),
  scheduledAt: z.string().min(1, "Scheduled date is required"),
  technicianId: z.string().optional(),
  notes: z.string().optional(),
  status: z.nativeEnum(AppointmentStatus).optional(),
  services: z.array(z.object({
    serviceId: z.string(),
    price: z.number().min(0),
  })).optional(),
})

type AppointmentFormData = z.infer<typeof appointmentSchema>

interface AppointmentFormProps {
  appointment?: Appointment | null
  onSubmit: () => void
  onCancel: () => void
}

interface ServiceSelection {
  serviceId: string
  price: number
  service?: Service
}

export function AppointmentForm({ appointment, onSubmit, onCancel }: AppointmentFormProps) {
  const [loading, setLoading] = useState(false)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [technicians, setTechnicians] = useState<Array<{ id: string; name: string; email: string }>>([])
  const [selectedServices, setSelectedServices] = useState<ServiceSelection[]>([])
  const [filteredVehicles, setFilteredVehicles] = useState<Vehicle[]>([])

  const form = useForm<AppointmentFormData>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: {
      customerId: appointment?.customerId || "",
      vehicleId: appointment?.vehicleId || "",
      scheduledAt: appointment?.scheduledAt 
        ? new Date(appointment.scheduledAt).toISOString().slice(0, 16) 
        : "",
      technicianId: appointment?.technicianId || "unassigned",
      notes: appointment?.notes || "",
      status: appointment?.status || AppointmentStatus.SCHEDULED,
      services: [],
    },
  })

  const selectedCustomerId = form.watch("customerId")

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch customers with their vehicles
        const customersResponse = await fetch("/api/customers?limit=1000")
        const customersData = await customersResponse.json()
        setCustomers(customersData.customers)
        
        // Extract all vehicles from customers
        const allVehicles = customersData.customers.flatMap((customer: Customer) => 
          customer.vehicles || []
        )
        setVehicles(allVehicles)

        // Fetch services
        const servicesResponse = await fetch("/api/services?active=true")
        const servicesData = await servicesResponse.json()
        setServices(servicesData.services)

        // Fetch technicians from users API
        const techniciansResponse = await fetch("/api/users?role=MECHANIC")
        if (techniciansResponse.ok) {
          const techniciansData = await techniciansResponse.json()
          setTechnicians(techniciansData.users.map((user: any) => ({
            id: user.id,
            name: user.name,
            email: user.email
          })))
        } else {
          // Fallback to mock technicians
          setTechnicians([
            { id: "1", name: "John Smith", email: "john@example.com" },
            { id: "2", name: "Jane Doe", email: "jane@example.com" },
            { id: "3", name: "Mike Johnson", email: "mike@example.com" },
          ])
        }

        // If editing appointment, set selected services
        if (appointment?.services) {
          const serviceSelections = appointment.services.map(vs => ({
            serviceId: vs.serviceId,
            price: vs.price,
            service: vs.service,
          }))
          setSelectedServices(serviceSelections)
        }
      } catch (error) {
        console.error("Error fetching data:", error)
      }
    }

    fetchData()
  }, [appointment])

  // Filter vehicles when customer is selected
  useEffect(() => {
    console.log("Filtering vehicles:", { selectedCustomerId, vehicles: vehicles.length })
    if (selectedCustomerId) {
      const customerVehicles = vehicles.filter(v => String(v.customerId) === String(selectedCustomerId))
      console.log("Filtered vehicles:", customerVehicles)
      setFilteredVehicles(customerVehicles)
      
      // If current vehicleId is not in filtered vehicles, reset it
      const currentVehicleId = form.getValues("vehicleId")
      if (currentVehicleId && !customerVehicles.find(v => String(v.id) === String(currentVehicleId))) {
        form.setValue("vehicleId", "")
      }
    } else {
      setFilteredVehicles([])
      form.setValue("vehicleId", "")
    }
  }, [selectedCustomerId, vehicles, form])

  const addService = (service: Service) => {
    const existingService = selectedServices.find(s => s.serviceId === service.id)
    if (!existingService) {
      setSelectedServices([...selectedServices, {
        serviceId: service.id,
        price: service.price,
        service,
      }])
    }
  }

  const removeService = (serviceId: string) => {
    setSelectedServices(selectedServices.filter(s => s.serviceId !== serviceId))
  }

  const updateServicePrice = (serviceId: string, price: number) => {
    setSelectedServices(selectedServices.map(s => 
      s.serviceId === serviceId ? { ...s, price } : s
    ))
  }

  const handleSubmit = async (data: AppointmentFormData) => {
    try {
      setLoading(true)
      
      // Convert "unassigned" to null for the API
      const submitData = {
        ...data,
        technicianId: data.technicianId === "unassigned" ? null : data.technicianId,
        services: selectedServices,
      }

      const url = appointment ? `/api/appointments/${appointment.id}` : "/api/appointments"
      const method = appointment ? "PUT" : "POST"

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(submitData),
      })

      if (response.ok) {
        onSubmit()
      } else {
        const error = await response.json()
        console.error("Error saving appointment:", error)
      }
    } catch (error) {
      console.error("Error saving appointment:", error)
    } finally {
      setLoading(false)
    }
  }

  const availableServices = services.filter(service => 
    !selectedServices.find(s => s.serviceId === service.id)
  )

  const totalPrice = selectedServices.reduce((sum, service) => sum + service.price, 0)

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="customerId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Customer</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a customer" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {customers.map((customer) => (
                      <SelectItem key={customer.id} value={customer.id}>
                        {customer.firstName} {customer.lastName}
                        {customer.email && ` (${customer.email})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="vehicleId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Vehicle</FormLabel>
                <Select onValueChange={field.onChange} value={field.value} disabled={!selectedCustomerId}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder={selectedCustomerId ? "Select a vehicle" : "Select customer first"} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {filteredVehicles.map((vehicle) => (
                      <SelectItem key={vehicle.id} value={vehicle.id}>
                        {vehicle.year} {vehicle.make} {vehicle.model}
                        {vehicle.licensePlate && ` (${vehicle.licensePlate})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="scheduledAt"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Date & Time</FormLabel>
                <FormControl>
                  <Input
                    type="datetime-local"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="technicianId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Technician</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a technician" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {technicians.map((technician) => (
                      <SelectItem key={technician.id} value={technician.id}>
                        {technician.name} ({technician.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {appointment && (
          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={AppointmentStatus.SCHEDULED}>Scheduled</SelectItem>
                    <SelectItem value={AppointmentStatus.IN_PROGRESS}>In Progress</SelectItem>
                    <SelectItem value={AppointmentStatus.COMPLETED}>Completed</SelectItem>
                    <SelectItem value={AppointmentStatus.CANCELLED}>Cancelled</SelectItem>
                    <SelectItem value={AppointmentStatus.NO_SHOW}>No Show</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {/* Services Selection */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Services
              <div className="text-sm text-gray-500">
                Total: ${totalPrice.toFixed(2)}
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Available Services */}
            {availableServices.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-2 block">Available Services</label>
                <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto">
                  {availableServices.map((service) => (
                    <div
                      key={service.id}
                      className="flex items-center justify-between p-2 border rounded cursor-pointer hover:bg-gray-50"
                      onClick={() => addService(service)}
                    >
                      <div className="flex-1">
                        <div className="font-medium">{service.name}</div>
                        <div className="text-sm text-gray-500">
                          <Clock className="inline mr-1 h-3 w-3" />
                          {service.duration} min
                        </div>
                      </div>
                      <div className="flex items-center">
                        <DollarSign className="h-3 w-3" />
                        <span className="font-medium">{service.price.toFixed(2)}</span>
                        <Plus className="ml-2 h-4 w-4" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Services */}
            {selectedServices.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-2 block">Selected Services</label>
                <div className="space-y-2">
                  {selectedServices.map((selection) => (
                    <div key={selection.serviceId} className="flex items-center justify-between p-2 border rounded">
                      <div className="flex-1">
                        <div className="font-medium">{selection.service?.name}</div>
                        <div className="text-sm text-gray-500">
                          <Clock className="inline mr-1 h-3 w-3" />
                          {selection.service?.duration} min
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center">
                          <DollarSign className="h-3 w-3" />
                          <Input
                            type="number"
                            step="0.01"
                            value={selection.price}
                            onChange={(e) => updateServicePrice(selection.serviceId, parseFloat(e.target.value) || 0)}
                            className="w-20 h-8 text-sm"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeService(selection.serviceId)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedServices.length === 0 && (
              <div className="text-center text-gray-500 py-4">
                No services selected. Click on available services to add them.
              </div>
            )}
          </CardContent>
        </Card>

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notes</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Enter any additional notes..."
                  className="resize-none"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Saving..." : appointment ? "Update Appointment" : "Schedule Appointment"}
          </Button>
        </div>
      </form>
    </Form>
  )
}