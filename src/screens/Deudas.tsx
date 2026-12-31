import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { db, pagarDeuda, type Deuda } from '../db'
import { duracion, mesDe, nivelEndeudamiento, nombreMes, ordenarDeudas, pesos, resumenMes, simularPlan, sumarMeses, type Metodo } from '../calc'
import { Acciones, Barra, Card, Fila, Tarjetas } from '../ui'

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
      { id: 'nombre', nombre: '¿A quién o qué debes?', valor: d?.nombre },
      { id: 'saldo', nombre: '¿Cuánto debes hoy?', tipo: 'monto', valor: d?.saldo },
      { id: 'cuota', nombre: '¿Cuánto pagas cada mes?', tipo: 'monto', valor: d?.cuota },
      { id: 'tasa', nombre: 'Interés al año % (está en tu extracto; si no sabes, pon 0)', tipo: 'numero', valor: d?.tasa ?? '0' },
      { id: 'dia', nombre: '¿Qué día pagas? (1 a 31)', tipo: 'numero', valor: d?.dia }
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
      <Card titulo="¿Debo mucho?" clase="ancho" ayuda="Compara lo que pagas en deudas con lo que ganas. Hasta 30 de cada 100 estás tranquilo; de 31 a 40 ten cuidado; de 41 a 60 es una alerta; más de 60 es muy grave.">
        {!cuotas ? <span>No tienes deudas. ✅</span> : !ingresos ? <span>Anota cuánto ganas para saberlo.</span> : (
          <>
            <div className="display grande">{n.pct <= 30 ? 'Estás tranquilo ✅' : n.pct <= 40 ? 'Ten cuidado ⚠️' : 'Es demasiado 🚨'}</div>
            <span>De cada <b>100 pesos</b> que ganas, <b>{n.pct}</b> se van en deudas.</span>
            <Barra nombre="Deudas al mes" valor={`${pesos(cuotas)} de ${pesos(ingresos)}`} pct={n.pct} />
          </>
        )}
      </Card>
    )
  }

  if (tab === 1) {
    const plan = simularPlan(activas, metodo, extra)
    const sinExtra = simularPlan(activas, metodo)
    const orden = ordenarDeudas(activas, metodo)
    let junto = extra
    if (!activas.length) return <Card titulo="Salir de deudas" clase="ancho"><span>No tienes deudas activas. 🎉</span></Card>
    return (
      <>
        <Card titulo="¿Cuál quieres pagar primero?" ayuda="En las dos pagas todas las cuotas cada mes. Cambia cuál deuda recibe la plata que se va liberando. Es un cálculo aproximado: tu banco puede cobrar seguros u otros cargos.">
          <Tarjetas
            valor={metodo}
            elegir={(m) => setMetodo(m as Metodo)}
            opciones={[
              ['bola', '⛄ La más pequeña (bola de nieve)', 'Terminas una rápido y te animas.'],
              ['avalancha', '🔥 La más cara (la de más interés)', 'Pagas menos plata en total.']
            ]}
          />
          <h2>🟣 Prueba: ¿y si pago más?</h2>
          <span>Mueve la bolita con el dedo. <b>No paga nada</b>, es solo para probar.</span>
          <label>
            <span>Plata extra cada mes: <b>{pesos(extra)}</b></span>
            <input type="range" min={0} max={1_000_000} step={25_000} value={extra} onChange={(e) => setExtra(Number(e.target.value))} />
            <span className="entre mut"><small>⬅️ Menos plata</small><small>Más plata ➡️</small></span>
          </label>
          {plan.pagable && (
            <div className="nota" aria-live="polite">
              {extra === 0 ? <>Sin plata extra terminas en <b>{duracion(plan.meses)}</b>.</> : <>Con <b>{pesos(extra)}</b> más cada mes terminas en <b>{duracion(plan.meses)}</b>.{sinExtra.pagable && <> Sin eso serían {duracion(sinExtra.meses)}.</>}</>}
            </div>
          )}
        </Card>
        <Card titulo={metodo === 'bola' ? 'Así crece tu bola de nieve' : 'Así vas saliendo'}>
          <span className="mut">{metodo === 'bola' ? 'Como una bola de nieve: empieza pequeña y crece al rodar.' : 'Primero atacas la que más intereses te cobra.'} Las demás siguen con su cuota.</span>
          {orden.map((d, i) => {
            junto += d.cuota
            return (
              <div className="paso" key={d.id}>
                <i>{i + 1}</i>
                <span>{i ? 'Terminas la anterior. Lo que pagabas se suma a ' : 'Pagas primero '}<b>{d.nombre}</b>: {pesos(junto)} al mes</span>
              </div>
            )
          })}
          {plan.pagable ? (
            <div className="nota" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <b>🎉 ¿Cuándo terminas?</b><br />
                En <b>{nombreMes(sumarMeses(mes, plan.meses)).toLowerCase()}</b> ya no debes nada. Faltan {duracion(plan.meses)}.
              </div>
              <div>
                <b>💸 ¿Cuánto pagas en total?</b>
                <div className="entre"><span>Lo que debes hoy</span><b>{pesos(total)}</b></div>
                <div className="entre"><span>+ Intereses (aprox.)</span><b>{pesos(plan.intereses)}</b></div>
                <div className="entre" style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 4 }}><span>= Total que pagas</span><b>{pesos(total + plan.intereses)}</b></div>
              </div>
              <div className="mut">Los intereses son lo que te cobran por prestarte plata.{extra > 0 && sinExtra.pagable && <> Por pagar más cada mes te ahorras <b>{pesos(sinExtra.intereses - plan.intereses)}</b>.</>}</div>
            </div>
          ) : <span className="error">Con esas cuotas las deudas no se terminan de pagar. Paga un poco más al mes.</span>}
        </Card>
      </>
    )
  }

  return (
    <>
      <Card titulo="En total debes" clase="hero ancho">
        <div className="display grande">{pesos(total)}</div>
        <span>Cada mes pagas {pesos(cuotas)}</span>
      </Card>
      <Card titulo="Mis deudas" clase="ancho" ayuda="El interés no se suma solo: cuando llegue tu extracto, edita el saldo para que coincida.">
        {ordenarDeudas(deudas, 'bola').map((d) => (
          <Fila key={d.id} titulo={d.nombre} detalle={`Pagas ${pesos(d.cuota)} el día ${d.dia} · interés ${d.tasa}% al año`} valor={pesos(d.saldo)}>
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
