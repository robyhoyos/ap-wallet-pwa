import { describe, expect, it } from 'vitest'
import { duracion, fechaDelMes, mesesParaMeta, mesesPendientes, nivelEndeudamiento, ordenarDeudas, pesos, resumenMes, simularPlan, sumarMeses, crearPlan, avancePlan , avisoDeuda, cuotasDeuda, primeraFecha } from './calc'

const d = (nombre: string, saldo: number, cuota: number, tasa = 0) => ({ nombre, saldo, cuota, tasa })

describe('fechas', () => {
  it('cambia de año', () => expect(sumarMeses('2026-12', 1)).toBe('2027-01'))
  it('ajusta días que no existen', () => expect(fechaDelMes('2027-02', 31)).toBe('2027-02-28'))
  it('anota solo los fijos ya cumplidos', () => {
    expect(mesesPendientes('2026-11', undefined, 5, '2027-01-04')).toEqual(['2026-11', '2026-12'])
    expect(mesesPendientes('2026-11', '2026-12', 5, '2027-01-05')).toEqual(['2027-01'])
  })
})

describe('resumen del mes', () => {
  it('no mezcla meses', () => {
    const r = resumenMes(
      [
        { tipo: 'ingreso', monto: 1000, clase: 'fijo', fecha: '2027-01-01' },
        { tipo: 'gasto', monto: 300, clase: 'fijo', fecha: '2027-01-02' },
        { tipo: 'gasto', monto: 100, clase: 'variable', fecha: '2027-01-03' },
        { tipo: 'gasto', monto: 900, clase: 'variable', fecha: '2026-12-03' }
      ],
      '2027-01'
    )
    expect(r).toMatchObject({ ingresos: 1000, gastado: 400, disponible: 600 })
  })
})

describe('deudas', () => {
  const deudas = [d('Grande', 1000, 100, 30), d('Pequeña', 200, 100, 5)]
  it('bola de nieve empieza por la menor', () => expect(ordenarDeudas(deudas, 'bola')[0].nombre).toBe('Pequeña'))
  it('avalancha empieza por la de mayor interés', () => expect(ordenarDeudas(deudas, 'avalancha')[0].nombre).toBe('Grande'))
  it('libera la cuota solo al terminar la deuda anterior', () => {
    const r = simularPlan([d('Grande', 1000, 100), d('Pequeña', 200, 100)], 'bola')
    expect(r.orden).toEqual([{ nombre: 'Pequeña', mes: 2 }, { nombre: 'Grande', mes: 6 }])
  })
  it('avalancha no paga más interés que bola de nieve', () => {
    expect(simularPlan(deudas, 'avalancha').intereses).toBeLessThanOrEqual(simularPlan(deudas, 'bola').intereses)
  })
  it('avisa cuando la cuota no cubre el interés', () => {
    expect(simularPlan([d('X', 10_000_000, 1000, 30)], 'bola').pagable).toBe(false)
  })
})

describe('otros', () => {
  it('niveles de endeudamiento', () => {
    expect(nivelEndeudamiento(30, 100).nivel).toBe('Saludable')
    expect(nivelEndeudamiento(61, 100).nivel).toBe('Crítico')
  })
  it('metas', () => {
    expect(mesesParaMeta(1000, 100, 300)).toBe(3)
    expect(duracion(14)).toBe('1 año y 2 meses')
  })
  it('formato en pesos', () => expect(pesos(3400000)).toBe('$3.400.000'))
})

describe('plan de cuotas', () => {
  it('reparte lo que falta y marca según lo guardado', () => {
    const p = crearPlan(6_000_000, 1_000_000, 20, 'mes')
    expect(p.valor).toBe(250_000)
    expect(avancePlan(p, 6_000_000, 1_000_000)).toEqual({ total: 20, hechas: 0, siguiente: 250_000 })
    expect(avancePlan(p, 6_000_000, 1_600_000)).toEqual({ total: 20, hechas: 2, siguiente: 150_000 })
    expect(avancePlan(p, 6_000_000, 6_000_000)).toEqual({ total: 20, hechas: 20, siguiente: 0 })
  })
  it('la última cuota es solo lo que falta', () => {
    const p = crearPlan(1000, 0, 3, 'dia')
    expect(avancePlan(p, 1000, 800)).toEqual({ total: 3, hechas: 2, siguiente: 200 })
  })
})

describe('cuotas de deudas', () => {
  const d = { saldo: 1_000_000, total: 1_000_000, cuota: 50_000, inicio: '2027-01-10' }
  it('arma las cuotas con fecha completa', () => {
    const c = cuotasDeuda(d)
    expect(c).toHaveLength(20)
    expect([c[0].fecha, c[19].fecha]).toEqual(['2027-01-10', '2028-08-10'])
  })
  it('avisa 5 días antes, el día y después hasta que se pague', () => {
    expect(avisoDeuda(d, '2027-01-04')).toBeNull()
    expect(avisoDeuda(d, '2027-01-05')?.texto).toBe('Faltan 5 días para pagar')
    expect(avisoDeuda(d, '2027-01-10')?.texto).toBe('Hoy debes pagar')
    expect(avisoDeuda(d, '2027-02-13')).toMatchObject({ atrasada: true, monto: 100_000 })
    expect(avisoDeuda({ ...d, saldo: 950_000 }, '2027-01-12')).toBeNull()
  })
  it('a una deuda antigua le pone la próxima fecha sin atrasarla', () => {
    expect(primeraFecha(10, '2026-12-31', false)).toBe('2027-01-10')
  })
  it('si abona de más, descuenta cuotas y solo una queda distinta', () => {
    const quedan = cuotasDeuda({ ...d, saldo: 880_000 }).filter((c) => !c.pagada)
    expect(quedan).toHaveLength(18)
    expect(quedan[0].falta).toBe(30_000)
    expect(quedan.slice(1).every((c) => c.falta === 50_000)).toBe(true)
  })
})
