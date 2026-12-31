export type Clase = 'fijo' | 'variable' | 'ahorro'
export interface MovBase { tipo: 'gasto' | 'ingreso'; monto: number; clase: Clase; fecha: string }
export interface DeudaBase { nombre: string; saldo: number; cuota: number; tasa: number }

export const pesos = (n: number) =>
  (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')

export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const mesDe = (fecha: string) => fecha.slice(0, 7)

export function sumarMeses(mes: string, n: number) {
  const [a, m] = mes.split('-').map(Number)
  return isoLocal(new Date(a, m - 1 + n, 1)).slice(0, 7)
}

export function nombreMes(mes: string, corto = false) {
  const [a, m] = mes.split('-').map(Number)
  const s = new Date(a, m - 1, 1).toLocaleDateString('es-CO', corto ? { month: 'short' } : { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1).replace('.', '')
}

/** Fecha de un día del mes; si el mes es más corto, usa el último día. */
export function fechaDelMes(mes: string, dia: number) {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(a, m, 0).getDate()
  return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
}

/** Meses de un gasto fijo que ya se cumplieron y aún no se han anotado. */
export function mesesPendientes(desde: string, ultimo: string | undefined, dia: number, hoy: string) {
  const res: string[] = []
  let mes = ultimo ? sumarMeses(ultimo, 1) : desde
  while (fechaDelMes(mes, dia) <= hoy) {
    res.push(mes)
    mes = sumarMeses(mes, 1)
  }
  return res
}

export function resumenMes(movs: MovBase[], mes: string) {
  const r = { ingresos: 0, fijo: 0, variable: 0, ahorro: 0, gastado: 0, disponible: 0 }
  for (const m of movs) {
    if (mesDe(m.fecha) !== mes) continue
    if (m.tipo === 'ingreso') r.ingresos += m.monto
    else r[m.clase] += m.monto
  }
  r.gastado = r.fijo + r.variable + r.ahorro
  r.disponible = r.ingresos - r.gastado
  return r
}

export const porcentaje = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : 0)

export function nivelEndeudamiento(cuotas: number, ingresos: number) {
  if (ingresos <= 0) return { pct: 0, nivel: cuotas > 0 ? 'Sin ingresos registrados' : 'Sin deudas' }
  const pct = porcentaje(cuotas, ingresos)
  const nivel = pct <= 30 ? 'Saludable' : pct <= 40 ? 'Moderado' : pct <= 60 ? 'Alerta' : 'Crítico'
  return { pct, nivel }
}

export type Metodo = 'bola' | 'avalancha'

export const ordenarDeudas = <T extends DeudaBase>(deudas: T[], metodo: Metodo) =>
  [...deudas].sort((a, b) => (metodo === 'bola' ? a.saldo - b.saldo : b.tasa - a.tasa || a.saldo - b.saldo))

/**
 * Simula mes a mes todas las deudas a la vez. El presupuesto mensual es la suma de las cuotas
 * más el abono extra; la cuota que se libera pasa a la siguiente deuda solo cuando la anterior
 * queda en cero. `tasa` es efectiva anual en porcentaje.
 */
export function simularPlan(deudas: DeudaBase[], metodo: Metodo, extra = 0) {
  const lista = ordenarDeudas(deudas.filter((d) => d.saldo > 0), metodo).map((d) => ({
    ...d,
    r: Math.pow(1 + d.tasa / 100, 1 / 12) - 1,
    fin: 0
  }))
  const presupuesto = lista.reduce((s, d) => s + d.cuota, 0) + extra
  let mes = 0
  let intereses = 0
  while (lista.some((d) => d.saldo > 0)) {
    if (++mes > 600) return { pagable: false, meses: 0, intereses: 0, orden: [] as { nombre: string; mes: number }[] }
    let caja = presupuesto
    for (const d of lista) {
      if (d.saldo <= 0) continue
      const interes = d.saldo * d.r
      intereses += interes
      d.saldo += interes
      const pago = Math.min(d.cuota, d.saldo, caja)
      d.saldo -= pago
      caja -= pago
    }
    for (const d of lista) {
      if (d.saldo <= 0 || caja <= 0) continue
      const pago = Math.min(d.saldo, caja)
      d.saldo -= pago
      caja -= pago
    }
    for (const d of lista) {
      if (d.saldo < 0.5) d.saldo = 0
      if (d.saldo === 0 && !d.fin) d.fin = mes
    }
  }
  const orden = lista.map((d) => ({ nombre: d.nombre, mes: d.fin })).sort((a, b) => a.mes - b.mes)
  return { pagable: true, meses: mes, intereses: Math.round(intereses), orden }
}

export const mesesParaMeta = (objetivo: number, ahorrado: number, aporte: number) =>
  ahorrado >= objetivo ? 0 : aporte > 0 ? Math.ceil((objetivo - ahorrado) / aporte) : Infinity

export function duracion(meses: number) {
  const a = Math.floor(meses / 12)
  const m = meses % 12
  const partes = []
  if (a) partes.push(`${a} ${a === 1 ? 'año' : 'años'}`)
  if (m || !a) partes.push(`${m} ${m === 1 ? 'mes' : 'meses'}`)
  return partes.join(' y ')
}

export type Cada = 'dia' | 'semana' | 'mes'
export interface Plan { cuotas: number; cada: Cada; valor: number; inicial: number }
/** Cuántas cuotas de cada tipo caben en un mes. */
export const POR_MES: Record<Cada, number> = { dia: 30, semana: 52 / 12, mes: 1 }

export function crearPlan(objetivo: number, ahorrado: number, cuotas: number, cada: Cada): Plan {
  // Se redondea a la centena de arriba para que la cuota sea fácil de guardar.
  const valor = Math.ceil((objetivo - ahorrado) / cuotas / 100) * 100
  return { cuotas, cada, valor, inicial: ahorrado }
}

/** Las casillas salen de la plata guardada: borrar un abono las desmarca solas. */
export function avancePlan(p: Plan, objetivo: number, ahorrado: number) {
  const total = Math.max(1, Math.ceil((objetivo - p.inicial) / p.valor))
  const puesto = Math.max(0, ahorrado - p.inicial)
  const completa = ahorrado >= objetivo
  const hechas = completa ? total : Math.min(total - 1, Math.floor(puesto / p.valor))
  const siguiente = completa ? 0 : Math.min(objetivo - ahorrado, p.valor * (hechas + 1) - puesto)
  return { total, hechas, siguiente }
}

export interface DeudaPlan { saldo: number; cuota: number; inicio: string; total: number }
export const DIAS_AVISO = 5
export const fechaLarga = (f: string) => {
  const [a, m, d] = f.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
}
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000)

/** Próxima fecha con ese día del mes; si ya se pagó este mes, pasa al siguiente. */
export function primeraFecha(dia: number, hoy: string, yaPago: boolean) {
  const mes = mesDe(hoy)
  const este = fechaDelMes(mes, dia)
  return !yaPago && este >= hoy ? este : fechaDelMes(sumarMeses(mes, 1), dia)
}

/** Las cuotas salen de lo que ya se pagó: borrar un pago las desmarca solas. */
export function cuotasDeuda(d: DeudaPlan) {
  const total = Math.max(d.total, d.saldo)
  const pagado = total - d.saldo
  const dia = Number(d.inicio.slice(8))
  const n = d.cuota > 0 ? Math.min(600, Math.ceil(total / d.cuota)) : 0
  return Array.from({ length: n }, (_, i) => {
    const monto = i === n - 1 ? total - d.cuota * i : d.cuota
    const falta = Math.max(0, Math.min(monto, d.cuota * i + monto - pagado))
    return { numero: i + 1, fecha: fechaDelMes(sumarMeses(mesDe(d.inicio), i), dia), monto, falta, pagada: falta === 0 }
  })
}

/** Aviso desde 5 días antes; si se pasa la fecha, sigue hasta que se pague. */
export function avisoDeuda(d: DeudaPlan, hoy: string) {
  if (d.saldo <= 0) return null
  const pendientes = cuotasDeuda(d).filter((c) => !c.pagada)
  const c = pendientes[0]
  if (!c) return null
  const dias = diasEntre(hoy, c.fecha)
  if (dias > DIAS_AVISO) return null
  const plural = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`
  if (dias < 0) {
    const atrasadas = pendientes.filter((x) => x.fecha < hoy)
    const monto = atrasadas.reduce((s, x) => s + x.falta, 0)
    return { atrasada: true, monto, texto: `Estás atrasado ${plural(-dias)}${atrasadas.length > 1 ? ` (${atrasadas.length} cuotas)` : ''}` }
  }
  return { atrasada: false, monto: c.falta, texto: dias === 0 ? 'Hoy debes pagar' : `${dias === 1 ? 'Falta 1 día' : `Faltan ${dias} días`} para pagar` }
}

/** Enlace para crear el recordatorio mensual en Google Calendar. */
export function enlaceCalendario(nombre: string, d: DeudaPlan) {
  const pendientes = cuotasDeuda(d).filter((c) => !c.pagada)
  const c = pendientes[0]
  if (!c) return ''
  const dia = (f: string) => f.replace(/-/g, '')
  const [a, m, x] = c.fecha.split('-').map(Number)
  const fin = isoLocal(new Date(a, m - 1, x + 1))
  const fijo = Number(d.inicio.slice(8)) > 28 ? ';BYMONTHDAY=-1' : ''
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE',
    text: `Pagar ${nombre}: ${pesos(d.cuota)}`,
    dates: `${dia(c.fecha)}/${dia(fin)}`,
    recur: `RRULE:FREQ=MONTHLY;COUNT=${pendientes.length}${fijo}`,
    details: 'Cuota anotada en AP Wallet'
  })
}
