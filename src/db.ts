import Dexie, { type Table } from 'dexie'
import { type Clase, fechaDelMes, isoLocal, mesDe, mesesPendientes, primeraFecha, sumarMeses, type Plan } from './calc'

export interface Perfil { id?: number; nombre: string; sal: string; pin: string; paleta: string; llave?: string; acceso?: 'pendiente' | 'aprobado' | 'rechazado'; dueno?: boolean }
export interface Mov { id?: number; perfil: number; tipo: 'gasto' | 'ingreso'; desc: string; monto: number; fecha: string; clase: Clase; deudaId?: number; metaId?: number }
export interface Fijo { id?: number; perfil: number; tipo: 'gasto' | 'ingreso'; desc: string; monto: number; dia: number; clase: Clase; desde: string; ultimo?: string }
export interface Deuda { id?: number; perfil: number; nombre: string; saldo: number; cuota: number; tasa: number; dia: number; inicio?: string; total?: number }
export interface Meta { id?: number; perfil: number; tipo: 'vivienda' | 'carro' | 'moto' | 'lote' | 'estudio' | 'viaje' | 'emergencia' | 'otra'; nombre: string; objetivo: number; ahorrado: number; aporte?: number; plan?: Plan }
export interface Compromiso { id?: number; perfil: number; texto: string; quien: string; hecho: boolean }
export interface Cita { id?: number; perfil: number; fecha: string; lugar: string; tema: string }

// Las versiones futuras deben agregar .version(n) con migración: nunca borrar datos del usuario.
class BaseDatos extends Dexie {
  perfiles!: Table<Perfil, number>
  movimientos!: Table<Mov, number>
  fijos!: Table<Fijo, number>
  deudas!: Table<Deuda, number>
  metas!: Table<Meta, number>
  compromisos!: Table<Compromiso, number>
  citas!: Table<Cita, number>
  constructor() {
    super('ap-wallet')
    this.version(1).stores({
      perfiles: '++id, &nombre',
      movimientos: '++id, perfil',
      fijos: '++id, perfil',
      deudas: '++id, perfil',
      metas: '++id, perfil',
      compromisos: '++id, perfil',
      citas: '++id, perfil'
    })
  }
}
export const db = new BaseDatos()

const TABLAS = ['movimientos', 'fijos', 'deudas', 'metas', 'compromisos', 'citas'] as const

async function hashPin(pin: string, sal: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sal + pin))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function crearPerfil(nombre: string, pin: string, paleta: string) {
  const existe = await db.perfiles.filter((p) => p.nombre.toLowerCase() === nombre.toLowerCase()).first()
  if (existe) throw new Error('Ya hay un perfil con ese nombre.')
  const sal = crypto.randomUUID()
  return db.perfiles.add({ nombre, sal, pin: await hashPin(pin, sal), paleta })
}

export async function entrar(nombre: string, pin: string) {
  const p = await db.perfiles.filter((x) => x.nombre.toLowerCase() === nombre.toLowerCase()).first()
  if (!p || p.pin !== (await hashPin(pin, p.sal))) throw new Error('Nombre o clave incorrecta.')
  return p.id!
}

/** Anota los movimientos fijos cuyo día ya llegó. */
export async function anotarFijos(perfil: number, hoy = isoLocal(new Date())) {
  await db.transaction('rw', db.fijos, db.movimientos, async () => {
    for (const f of await db.fijos.where({ perfil }).toArray()) {
      const meses = mesesPendientes(f.desde, f.ultimo, f.dia, hoy)
      if (!meses.length) continue
      await db.movimientos.bulkAdd(
        meses.map((m) => ({ perfil, tipo: f.tipo, desc: f.desc, monto: f.monto, clase: f.clase, fecha: fechaDelMes(m, f.dia) }))
      )
      await db.fijos.update(f.id!, { ultimo: meses[meses.length - 1] })
    }
  })
}

/** Las deudas anotadas antes no tenían fechas: se les pone desde la próxima, sin marcarlas atrasadas. */
export async function completarDeudas(perfil: number, hoy = isoLocal(new Date())) {
  await db.transaction('rw', db.deudas, db.movimientos, async () => {
    const movs = await db.movimientos.where({ perfil }).toArray()
    for (const d of await db.deudas.where({ perfil }).toArray()) {
      if (d.inicio) continue
      const yaPago = movs.some((m) => m.deudaId === d.id && mesDe(m.fecha) === mesDe(hoy))
      await db.deudas.update(d.id!, { inicio: primeraFecha(d.dia, hoy, yaPago), total: d.saldo })
    }
  })
}

export async function pagarDeuda(d: Deuda, monto: number, fecha: string) {
  await db.transaction('rw', db.deudas, db.movimientos, async () => {
    const pago = Math.min(monto, d.saldo)
    await db.deudas.update(d.id!, { saldo: d.saldo - pago })
    await db.movimientos.add({ perfil: d.perfil, tipo: 'gasto', desc: `Pago ${d.nombre}`, monto: pago, fecha, clase: 'fijo', deudaId: d.id })
  })
}

export async function abonarMeta(m: Meta, monto: number, fecha: string) {
  await db.transaction('rw', db.metas, db.movimientos, async () => {
    await db.metas.update(m.id!, { ahorrado: m.ahorrado + monto })
    await db.movimientos.add({ perfil: m.perfil, tipo: 'gasto', desc: `Ahorro ${m.nombre}`, monto, fecha, clase: 'ahorro', metaId: m.id })
  })
}

/** Borra un movimiento y deshace su efecto en la deuda o meta que tocó. */
export async function borrarMov(m: Mov) {
  await db.transaction('rw', db.movimientos, db.deudas, db.metas, async () => {
    if (m.deudaId) await db.deudas.where('id').equals(m.deudaId).modify((d) => { d.saldo += m.monto })
    if (m.metaId) await db.metas.where('id').equals(m.metaId).modify((x) => { x.ahorrado -= m.monto })
    await db.movimientos.delete(m.id!)
  })
}

export async function exportar(perfil: number) {
  const datos: Record<string, unknown> = { app: 'ap-wallet', version: 1, fecha: new Date().toISOString() }
  for (const t of TABLAS) datos[t] = await db.table(t).where({ perfil }).toArray()
  return JSON.stringify(datos, null, 2)
}

/** Reemplaza los datos del perfil con los de la copia. Los ids se reasignan. */
export async function importar(perfil: number, texto: string) {
  const datos = JSON.parse(texto)
  if (datos?.app !== 'ap-wallet' || !TABLAS.every((t) => Array.isArray(datos[t]))) throw new Error('El archivo no es una copia de AP Wallet.')
  await db.transaction('rw', TABLAS.map((t) => db.table(t)), async () => {
    for (const t of TABLAS) await db.table(t).where({ perfil }).delete()
    const ids: Record<'deudas' | 'metas', Map<number, number>> = { deudas: new Map(), metas: new Map() }
    for (const t of ['deudas', 'metas'] as const)
      for (const { id, ...x } of datos[t]) ids[t].set(id, (await db.table(t).add({ ...x, perfil })) as number)
    for (const { id: _, deudaId, metaId, ...x } of datos.movimientos)
      await db.movimientos.add({ ...x, perfil, deudaId: ids.deudas.get(deudaId), metaId: ids.metas.get(metaId) })
    for (const t of ['fijos', 'compromisos', 'citas'] as const)
      for (const { id: _, ...x } of datos[t]) await db.table(t).add({ ...x, perfil })
  })
}

/** Datos de ejemplo (ficticios) para conocer la app. Solo en un perfil vacío. */
export async function cargarEjemplo(perfil: number) {
  const hoy = isoLocal(new Date())
  const mes = mesDe(hoy)
  const movs: Omit<Mov, 'perfil'>[] = []
  for (let i = 5; i >= 0; i--) {
    const m = sumarMeses(mes, -i)
    const f = (d: number) => (i === 0 ? hoy : fechaDelMes(m, d))
    movs.push(
      { tipo: 'ingreso', desc: 'Salario', monto: 3_400_000, clase: 'fijo', fecha: f(1) },
      { tipo: 'gasto', desc: 'Arriendo', monto: 950_000, clase: 'fijo', fecha: f(5) },
      { tipo: 'gasto', desc: 'Mercado', monto: 520_000 + (i % 3) * 60_000, clase: 'variable', fecha: f(8) },
      { tipo: 'gasto', desc: 'Salidas', monto: 120_000 + (i % 2) * 90_000, clase: 'variable', fecha: f(14) }
    )
  }
  await db.transaction('rw', db.movimientos, db.deudas, db.metas, db.compromisos, async () => {
    await db.movimientos.bulkAdd(movs.map((m) => ({ ...m, perfil })))
    const deudas = [
      { perfil, nombre: 'Celular', saldo: 540_000, cuota: 90_000, tasa: 3, dia: 18 },
      { perfil, nombre: 'Tarjeta de crédito', saldo: 1_800_000, cuota: 180_000, tasa: 28, dia: 12 },
      { perfil, nombre: 'Crédito educativo', saldo: 4_200_000, cuota: 150_000, tasa: 14, dia: 25 }
    ]
    for (const d of deudas) {
      const deudaId = await db.deudas.add(d)
      const fecha = fechaDelMes(mes, d.dia)
      if (fecha < hoy) await db.movimientos.add({ perfil, tipo: 'gasto', desc: `Pago ${d.nombre}`, monto: d.cuota, clase: 'fijo', fecha, deudaId })
    }
    await db.metas.bulkAdd([
      { perfil, tipo: 'vivienda', nombre: 'Casa (cuota inicial)', objetivo: 52_650_000, ahorrado: 8_400_000, aporte: 500_000 },
      { perfil, tipo: 'emergencia', nombre: 'Imprevistos', objetivo: 5_100_000, ahorrado: 2_100_000, aporte: 200_000 }
    ])
    await db.compromisos.bulkAdd([
      { perfil, texto: 'Revisar gastos del mes', quien: 'Ana', hecho: false },
      { perfil, texto: 'Abonar a la tarjeta', quien: 'Carlos', hecho: false }
    ])
  })
}
