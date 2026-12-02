import { createContext, useContext, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react'
import { dateKeyInTimeZone, yearMonthInTimeZone } from './time-zone'

export type DemoService = { id: string; name: string; price: number; duration_minutes: number; is_active: boolean }
export type DemoProduct = { id: string; name: string; sale_price: number; stock_on_hand: number; is_active: boolean }
export type DemoSale = { id: string; customer: string; items: string[]; barberId: string; barberName: string; total: number; method: string; date: string; createdAt?: string }
export type DemoBarber = { id: string; name: string; specialty: string; active: boolean }
export type DemoCashSession = { id: string; opened_at: string; opening_amount: number; closed_at: string | null; closing_amount: number | null; notes: string | null }
export type DemoCashPayment = { id: string; method: string; amount: number; created_at: string }
export type DemoExpense = { id: string; category: string; description: string; amount: number; spent_at: string; payment_method: string | null }
export type DemoSpace = { id: string; name: string; monthly_rent: number; is_active: boolean }
export type DemoTenant = { id: string; space_id: string; full_name: string; phone: string | null; is_active: boolean }
export type DemoCharge = { id: string; tenant_id: string; period: string; amount: number; due_date: string; status: string }
export type DemoRentPayment = { id: string; charge_id: string; amount: number; paid_at: string; method: string }
export type DemoBranch = { id: string; name: string; address: string | null; phone: string | null; timezone: string; currency: string }

type Store = {
  services: DemoService[]; setServices: Dispatch<SetStateAction<DemoService[]>>
  products: DemoProduct[]; setProducts: Dispatch<SetStateAction<DemoProduct[]>>
  sales: DemoSale[]; setSales: Dispatch<SetStateAction<DemoSale[]>>
  barbers: DemoBarber[]; setBarbers: Dispatch<SetStateAction<DemoBarber[]>>
  cashSessions: DemoCashSession[]; setCashSessions: Dispatch<SetStateAction<DemoCashSession[]>>
  cashPayments: DemoCashPayment[]; setCashPayments: Dispatch<SetStateAction<DemoCashPayment[]>>
  expenses: DemoExpense[]; setExpenses: Dispatch<SetStateAction<DemoExpense[]>>
  spaces: DemoSpace[]; setSpaces: Dispatch<SetStateAction<DemoSpace[]>>
  tenants: DemoTenant[]; setTenants: Dispatch<SetStateAction<DemoTenant[]>>
  charges: DemoCharge[]; setCharges: Dispatch<SetStateAction<DemoCharge[]>>
  rentPayments: DemoRentPayment[]; setRentPayments: Dispatch<SetStateAction<DemoRentPayment[]>>
  branch: DemoBranch; setBranch: Dispatch<SetStateAction<DemoBranch>>
}

const StoreContext = createContext<Store | null>(null)

export function DemoStoreProvider({ children }: PropsWithChildren) {
  const now = new Date()
  const today = dateKeyInTimeZone(now, 'America/Guayaquil')
  const month = yearMonthInTimeZone(now, 'America/Guayaquil')
  const [services, setServices] = useState<DemoService[]>([
    { id: 'svc-classic', name: 'Corte clásico', price: 12, duration_minutes: 30, is_active: true },
    { id: 'svc-fade-beard', name: 'Fade + barba', price: 18, duration_minutes: 50, is_active: true },
    { id: 'svc-design', name: 'Corte + diseño', price: 16, duration_minutes: 45, is_active: true },
    { id: 'svc-kids', name: 'Corte infantil', price: 10, duration_minutes: 30, is_active: true },
    { id: 'svc-manicure', name: 'Manicure básica', price: 15, duration_minutes: 45, is_active: true },
  ])
  const [products, setProducts] = useState<DemoProduct[]>([
    { id: 'prod-pomade', name: 'Pomada mate Imperium', sale_price: 14, stock_on_hand: 12, is_active: true },
    { id: 'prod-wax', name: 'Cera de fijación', sale_price: 11.5, stock_on_hand: 8, is_active: true },
    { id: 'prod-oil', name: 'Aceite para barba', sale_price: 9, stock_on_hand: 2, is_active: true },
    { id: 'prod-shampoo', name: 'Shampoo carbón', sale_price: 12, stock_on_hand: 0, is_active: true },
    { id: 'prod-powder', name: 'Polvo texturizador', sale_price: 16, stock_on_hand: 6, is_active: true },
  ])
  const [sales, setSales] = useState<DemoSale[]>([
    { id: '1048', customer: 'Andrés M.', items: ['Corte + perfilado'], barberId: 'preview-barber-mateo', barberName: 'Mateo Rivera', total: 18, method: 'Efectivo', date: 'Hoy · 10:42' },
    { id: '1047', customer: 'Venta mostrador', items: ['Pomada mate Imperium × 1'], barberId: 'preview-barber-diego', barberName: 'Diego Pérez', total: 14, method: 'Transferencia', date: 'Hoy · 10:18' },
    { id: '1046', customer: 'José L.', items: ['Corte clásico'], barberId: 'preview-barber-luis', barberName: 'Luis Andrade', total: 12, method: 'Transferencia', date: 'Hoy · 09:55' },
  ])
  const [barbers, setBarbers] = useState<DemoBarber[]>([
    { id: 'preview-barber-mateo', name: 'Mateo Rivera', specialty: 'Fades y diseños', active: true },
    { id: 'preview-barber-diego', name: 'Diego Pérez', specialty: 'Corte y barba', active: true },
    { id: 'preview-barber-luis', name: 'Luis Andrade', specialty: 'Corte clásico', active: true },
  ])
  const [cashSessions, setCashSessions] = useState<DemoCashSession[]>([])
  const [cashPayments, setCashPayments] = useState<DemoCashPayment[]>([])
  const [expenses, setExpenses] = useState<DemoExpense[]>([
    { id: 'demo-expense-1', category: 'Insumos', description: 'Compra de toallas', amount: 24, spent_at: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString(), payment_method: 'cash' },
  ])
  const [spaces, setSpaces] = useState<DemoSpace[]>([
    { id: 'demo-space-chair', name: 'Silla de barbería 1', monthly_rent: 180, is_active: true },
    { id: 'demo-space-nails', name: 'Cabina de uñas', monthly_rent: 220, is_active: true },
  ])
  const [tenants, setTenants] = useState<DemoTenant[]>([
    { id: 'demo-tenant-diego', space_id: 'demo-space-chair', full_name: 'Diego Pérez', phone: '099 123 4567', is_active: true },
  ])
  const [charges, setCharges] = useState<DemoCharge[]>([
    { id: 'demo-charge-current', tenant_id: 'demo-tenant-diego', period: `${month}-01`, amount: 180, due_date: today, status: 'pending' },
  ])
  const [rentPayments, setRentPayments] = useState<DemoRentPayment[]>([])
  const [branch, setBranch] = useState<DemoBranch>({ id: 'preview-branch', name: 'Sucursal principal', address: 'Quito, Ecuador', phone: '', timezone: 'America/Guayaquil', currency: 'USD' })
  return <StoreContext.Provider value={{ services, setServices, products, setProducts, sales, setSales, barbers, setBarbers, cashSessions, setCashSessions, cashPayments, setCashPayments, expenses, setExpenses, spaces, setSpaces, tenants, setTenants, charges, setCharges, rentPayments, setRentPayments, branch, setBranch }}>{children}</StoreContext.Provider>
}

export function useDemoStore() { return useContext(StoreContext) }
