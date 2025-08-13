import jwt from "jsonwebtoken"
import { cookies } from "next/headers"
import { UserRole } from "@/types"

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key"

export interface UserPayload {
  userId: string
  email: string
  role: UserRole
}

export function verifyToken(token: string): UserPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as UserPayload
    return decoded
  } catch (error) {
    return null
  }
}

export async function getCurrentUser(): Promise<UserPayload | null> {
  try {
    const cookieStore = cookies()
    const token = cookieStore.get("auth-token")?.value

    if (!token) {
      return null
    }

    return verifyToken(token)
  } catch (error) {
    return null
  }
}

export async function requireAuth(): Promise<UserPayload> {
  const user = await getCurrentUser()
  
  if (!user) {
    throw new Error("Authentication required")
  }
  
  return user
}

export async function requireRole(requiredRole: UserRole): Promise<UserPayload> {
  const user = await requireAuth()
  
  if (user.role !== requiredRole) {
    throw new Error(`Insufficient permissions. Required role: ${requiredRole}`)
  }
  
  return user
}

export function createToken(payload: UserPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "24h" })
}