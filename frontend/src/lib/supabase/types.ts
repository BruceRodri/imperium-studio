export type AppRole = 'admin' | 'barber'

export type BranchMembership = {
  branchId: string
  branchName: string
  timezone: string
  role: AppRole
  userId: string
}

export type SaleItemType = 'service' | 'product'

export type AppointmentStatus = 'booked' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
