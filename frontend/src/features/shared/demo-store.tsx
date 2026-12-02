import { createContext, useContext, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react'

export type DemoService = { id: string; name: string; price: number; duration_minutes: number; is_active: boolean }
export type DemoProduct = { id: string; name: string; sale_price: number; stock_on_hand: number; is_active: boolean }
export type DemoSale = { id: string; customer: string; items: string[]; barberId: string; barberName: string; total: number; method: string; date: string }
export type DemoBarber = { id: string; name: string; specialty: string; active: boolean }

type Store = {
  services: DemoService[]; setServices: Dispatch<SetStateAction<DemoService[]>>
  products: DemoProduct[]; setProducts: Dispatch<SetStateAction<DemoProduct[]>>
  sales: DemoSale[]; setSales: Dispatch<SetStateAction<DemoSale[]>>
  barbers: DemoBarber[]; setBarbers: Dispatch<SetStateAction<DemoBarber[]>>
}

const StoreContext = createContext<Store | null>(null)

export function DemoStoreProvider({ children }: PropsWithChildren) {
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
  return <StoreContext.Provider value={{ services, setServices, products, setProducts, sales, setSales, barbers, setBarbers }}>{children}</StoreContext.Provider>
}

export function useDemoStore() { return useContext(StoreContext) }
