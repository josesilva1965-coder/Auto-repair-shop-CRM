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
import { Switch } from "@/components/ui/switch"
import { Service, ServiceCategory } from "@/types"

const serviceSchema = z.object({
  name: z.string().min(1, "Service name is required"),
  description: z.string().optional(),
  price: z.number().min(0, "Price must be positive"),
  duration: z.number().min(1, "Duration must be at least 1 minute"),
  category: z.nativeEnum(ServiceCategory, {
    required_error: "Category is required",
  }),
  isActive: z.boolean().default(true),
  technicianId: z.string().optional(),
})

type ServiceFormData = z.infer<typeof serviceSchema>

interface ServiceFormProps {
  service?: Service | null
  onSubmit: () => void
  onCancel: () => void
}

const categoryOptions: { value: ServiceCategory; label: string }[] = [
  { value: ServiceCategory.OIL_CHANGE, label: "Oil Change" },
  { value: ServiceCategory.TIRE_SERVICE, label: "Tire Service" },
  { value: ServiceCategory.BRAKE_SERVICE, label: "Brake Service" },
  { value: ServiceCategory.ENGINE_SERVICE, label: "Engine Service" },
  { value: ServiceCategory.TRANSMISSION, label: "Transmission" },
  { value: ServiceCategory.ELECTRICAL, label: "Electrical" },
  { value: ServiceCategory.AC_SERVICE, label: "AC Service" },
  { value: ServiceCategory.INSPECTION, label: "Inspection" },
  { value: ServiceCategory.MAINTENANCE, label: "Maintenance" },
  { value: ServiceCategory.REPAIR, label: "Repair" },
  { value: ServiceCategory.OTHER, label: "Other" },
]

export function ServiceForm({ service, onSubmit, onCancel }: ServiceFormProps) {
  const [loading, setLoading] = useState(false)
  const [technicians, setTechnicians] = useState<Array<{ id: string; name: string; email: string }>>([])

  const form = useForm<ServiceFormData>({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      name: service?.name || "",
      description: service?.description || "",
      price: service?.price || 0,
      duration: service?.duration || 30,
      category: service?.category || ServiceCategory.OTHER,
      isActive: service?.isActive ?? true,
      technicianId: service?.technicianId || "unassigned",
    },
  })

  const fetchTechnicians = async () => {
    try {
      const response = await fetch('/api/users')
      if (response.ok) {
        const users = await response.json()
        // Filter for users with MECHANIC role or suitable for being technicians
        const technicians = users.filter((user: any) => 
          user.role === 'MECHANIC' || user.role === 'ADMIN' || user.role === 'MANAGER'
        )
        setTechnicians(technicians)
      } else {
        // Fallback to mock data if API fails
        setTechnicians([
          { id: "1", name: "John Smith", email: "john@example.com" },
          { id: "2", name: "Jane Doe", email: "jane@example.com" },
          { id: "3", name: "Mike Johnson", email: "mike@example.com" },
        ])
      }
    } catch (error) {
      console.error("Error fetching technicians:", error)
      // Fallback to mock data
      setTechnicians([
        { id: "1", name: "John Smith", email: "john@example.com" },
        { id: "2", name: "Jane Doe", email: "jane@example.com" },
        { id: "3", name: "Mike Johnson", email: "mike@example.com" },
      ])
    }
  }

  useEffect(() => {
    fetchTechnicians()
  }, [])

  const handleSubmit = async (data: ServiceFormData) => {
    try {
      setLoading(true)
      
      // Convert "unassigned" to null for the API
      const submitData = {
        ...data,
        technicianId: data.technicianId === "unassigned" ? null : data.technicianId,
      }
      
      const url = service ? `/api/services/${service.id}` : "/api/services"
      const method = service ? "PUT" : "POST"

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
        console.error("Error saving service:", error)
      }
    } catch (error) {
      console.error("Error saving service:", error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Service Name</FormLabel>
              <FormControl>
                <Input placeholder="e.g., Oil Change" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Describe the service..."
                  className="resize-none"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="price"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Price ($)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    {...field}
                    onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="duration"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Duration (minutes)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="30"
                    {...field}
                    onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="category"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Category</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {categoryOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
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
          name="technicianId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Default Technician</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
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

        <FormField
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <FormLabel>Active Status</FormLabel>
                <div className="text-sm text-gray-500">
                  Active services are available for booking
                </div>
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />

        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? "Saving..." : service ? "Update Service" : "Create Service"}
          </Button>
        </div>
      </form>
    </Form>
  )
}