import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { db, pagarDeuda, type Deuda } from '../db'
import { duracion, mesDe, nivelEndeudamiento, nombreMes, ordenarDeudas, pesos, resumenMes, simularPlan, sumarMeses, type Metodo } from '../calc'
import { Acciones, Barra, Card, Fila } from '../ui'

export default function Deudas({ datos, tab, abrir }: PropsPantalla) {
  const { deudas, movimientos, hoy } = datos
  const perfil = datos.perfil.id!
  const mes = mesDe(hoy)
  const [metodo, setMetodo] = useState<Metodo>('bola')
  const [extra, setExtra] = useState(0)
  const activas = deudas.filter((d) => d.saldo > 0)
  const total = activas.reduce((s, d) => s + d.saldo, 0)
  const cuotas = activas.reduce((s, d) => s + d.cuota, 0)

  const formDeuda = (d?: Deuda) => abrir({
    titulo: d ? 'Editar deuda' : 'Nueva deuda',
    campos: [
      { id: 'nombre', nombre: 'Nombre', valor: d?.nombre },
      { id: 'saldo', nombre: 'Saldo que debes hoy', tipo: 'monto', valor: d?.saldo },
      { id: 'cuota', nombre: 'Cuota mensual', tipo: 'monto', valor: d?.cuota },
      { id: 'tasa', nombre: 'Interés anual % (E.A.)', tipo: 'numero', valor: d?.tasa ?? '0' },
      { id: 'dia', nombre: 'Día de pago (1 a 31)', tipo: 'numero', valor: d?.dia }
    ],
    resumen: (v) => `¿Guardar ${v.nombre}: debes ${pesos(Number(v.saldo))}, cuota ${pesos(Number(v.cuota))}?`,
    confirmar: async (v) => {
      const dia = Number(v.dia)
      const tasa = Number(v.tasa)
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new Error('El día debe estar entre 1 y 31.')
      if (!(tasa >= 0 && tasa < 200)) throw new Error('Revisa el interés anual.')
      const nueva = { perfil, nombre: v.nombre.trim(), saldo: Number(v.saldo), cuota: Number(v.cuota), tasa, dia }
      if (d) await db.deudas.update(d.id!, nueva)
      else await db.deudas.add(nueva)
    }
  })

  const pagar = (d: Deuda) => abrir({
    titulo: `Pagar ${d.nombre}`,
    campos: [
      { id: 'monto', nombre: 'Monto pagado', tipo: 'monto', valor: Math.min(d.cuota, d.saldo) },
      { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: hoy }
    ],
    resumen: (v) => `¿Registrar pago de ${pesos(Math.min(Number(v.monto), d.saldo))}? El saldo bajará y se anotará como gasto.`,
    confirmar: (v) => pagarDeuda(d, Number(v.monto), v.fecha)
  })

  if (tab === 2) {
    const ingresos = resumenMes(movimientos, mes).ingresos || resumenMes(movimientos, sumarMeses(mes, -1)).ingresos
    const n = nivelEndeudamiento(cuotas, ingresos)
    return (
      <Card titulo="Nivel de endeudamiento" clase="ancho" ayuda="Cuotas sobre tus ingresos: hasta 30% saludable, 31–40% moderado, 41–60% alerta y más de 60% crítico.">
        <div className="display grande">{ingresos ? `${n.pct}% · ${n.nivel}` : n.nivel}</div>
        <Barra nombre="Cuotas sobre ingreso" valor={`${pesos(cuotas)} de ${pesos(ingresos)}`} pct={n.pct} />
      </Card>
    )
  }

  if (tab === 1) {
    const plan = simularPlan(activas, metodo, extra)
    const sinExtra = simularPlan(activas, metodo)
    return (
      <Card titulo={metodo === 'bola' ? 'Bola de nieve: la más pequeña primero' : 'Avalancha: mayor interés primero'} clase="ancho" ayuda="Cuando terminas una deuda, su cuota pasa a la siguiente. Bola de nieve motiva porque cierras deudas rápido; avalancha suele ahorrar intereses. Es una estimación: tu banco puede cobrar seguros u otros cargos.">
        <div className="segmento">
          {(['bola', 'avalancha'] as const).map((m) => (
            <button key={m} className={`nav ${metodo === m ? 'sel' : ''}`} aria-pressed={metodo === m} onClick={() => setMetodo(m)}>{m === 'bola' ? 'Bola de nieve' : 'Avalancha'}</button>
          ))}
        </div>
        {!activas.length ? <span className="mut">No tienes deudas activas. 🎉</span> : (
          <>
            <label>
              <span>Abono extra al mes: <b>{pesos(extra)}</b></span>
              <input type="range" min={0} max={1_000_000} step={25_000} value={extra} onChange={(e) => setExtra(Number(e.target.value))} />
            </label>
            {plan.pagable ? (
              <>
                <div className="display grande">{duracion(plan.meses)}</div>
                <span className="mut">Intereses estimados {pesos(plan.intereses)}{extra > 0 && sinExtra.pagable ? ` · ahorras ${pesos(sinExtra.intereses - plan.intereses)} y ${sinExtra.meses - plan.meses} meses` : ''}</span>
                {plan.orden.map((o, i) => <Fila key={i} titulo={`${i + 1}. ${o.nombre}`} detalle="Terminas en" valor={nombreMes(sumarMeses(mes, o.mes))} />)}
              </>
            ) : <span className="error">Con estas cuotas las deudas no se terminan de pagar. Sube el abono extra o revisa cuotas e intereses.</span>}
          </>
        )}
      </Card>
    )
  }

  return (
    <>
      <Card titulo="Saldo total" clase="hero ancho">
        <div className="display grande">{pesos(total)}</div>
        <span>Cuotas del mes: {pesos(cuotas)}</span>
      </Card>
      <Card titulo="Mis deudas" clase="ancho" ayuda="El interés no se suma solo: cuando llegue tu extracto, edita el saldo para que coincida.">
        {ordenarDeudas(deudas, 'bola').map((d) => (
          <Fila key={d.id} titulo={d.nombre} detalle={`Cuota ${pesos(d.cuota)} · ${d.tasa}% anual · día ${d.dia}`} valor={pesos(d.saldo)}>
            {d.saldo > 0 ? <button className="sec" onClick={() => pagar(d)}>Pagar</button> : <span>✓ Pagada</span>}
            <Acciones nombre={d.nombre} editar={() => formDeuda(d)} borrar={() => abrir({ titulo: 'Eliminar', resumen: () => `¿Eliminar la deuda "${d.nombre}"? Los pagos anotados se conservan.`, confirmar: () => db.deudas.delete(d.id!) })} />
          </Fila>
        ))}
        {!deudas.length && <span className="mut">No has agregado deudas.</span>}
        <button className="pri" onClick={() => formDeuda()}>+ Nueva deuda</button>
      </Card>
    </>
  )
}
