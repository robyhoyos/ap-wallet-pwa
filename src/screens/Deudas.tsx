import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { db, pagarDeuda, type Deuda } from '../db'
import { cuotasDeuda, duracion, enlaceCalendario, fechaLarga, mesDe, nivelEndeudamiento, nombreMes, ordenarDeudas, pesos, primeraFecha, resumenMes, simularPlan, sumarMeses, type DeudaPlan, type Metodo } from '../calc'
import { Acciones, Barra, Card, Tarjetas, type Dialogo } from '../ui'

export default function Deudas({ datos, tab, abrir }: PropsPantalla) {
  const { deudas, movimientos, hoy } = datos
  const perfil = datos.perfil.id!
  const mes = mesDe(hoy)
  const [metodo, setMetodo] = useState<Metodo>('bola')
  const [extra, setExtra] = useState(0)
  const activas = deudas.filter((d) => d.saldo > 0)
  const total = activas.reduce((s, d) => s + d.saldo, 0)
  const cuotas = activas.reduce((s, d) => s + d.cuota, 0)

  const planDe = (v: Record<string, string>) => {
    const saldo = Number(v.saldo), cuota = Number(v.cuota)
    if (!saldo || !cuota || !v.inicio) return ''
    const c = cuotasDeuda({ saldo, cuota, total: saldo, inicio: v.inicio })
    return `Son ${c.length} ${c.length === 1 ? 'cuota' : 'cuotas'}. Terminas el ${fechaLarga(c[c.length - 1].fecha)}.${Number(v.tasa) > 0 ? ' Con intereses pueden ser más.' : ''}`
  }

  const formDeuda = (d?: Deuda) => {
    const siguiente = d?.inicio ? cuotasDeuda(d as DeudaPlan).find((c) => !c.pagada)?.fecha : undefined
    abrir({
      titulo: d ? 'Editar deuda' : 'Nueva deuda',
      campos: [
        { id: 'nombre', nombre: '¿Qué debes?', valor: d?.nombre },
        { id: 'saldo', nombre: d ? '¿Cuánto te falta pagar?' : '¿Cuánto debes en total?', tipo: 'monto', valor: d?.saldo },
        { id: 'cuota', nombre: '¿Cuánto puedes dar cada mes?', tipo: 'monto', valor: d?.cuota },
        { id: 'inicio', nombre: d ? '¿Cuándo es tu próximo pago?' : '¿Cuándo es el primer pago?', tipo: 'fecha', valor: siguiente ?? primeraFecha(Number(hoy.slice(8)), hoy, true) },
        { id: 'tasa', nombre: 'Interés al año % (si no sabes, deja 0)', tipo: 'numero', valor: d?.tasa ?? '0' }
      ],
      vista: planDe,
      resumen: (v) => `¿Guardar ${v.nombre}? Debes ${pesos(Number(v.saldo))} y das ${pesos(Number(v.cuota))} cada mes. ${planDe(v)}`,
      confirmar: async (v) => {
        const tasa = Number(v.tasa)
        const saldo = Number(v.saldo), cuota = Number(v.cuota)
        if (!(tasa >= 0 && tasa < 200)) throw new Error('Revisa el interés anual.')
        if (Math.ceil(saldo / cuota) > 600) throw new Error('Con esa cuota serían demasiados años. Sube la cuota.')
        // Si no cambian plata ni fecha, se conservan las cuotas ya marcadas.
        const igual = d?.inicio && saldo === d.saldo && cuota === d.cuota && v.inicio === siguiente
        const nueva = { perfil, nombre: v.nombre.trim(), saldo, cuota, tasa, ...(igual ? {} : { total: saldo, inicio: v.inicio, dia: Number(v.inicio.slice(8)) }) }
        if (d) await db.deudas.update(d.id!, nueva)
        else await db.deudas.add(nueva as Deuda)
      }
    })
  }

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
      {ordenarDeudas(deudas, 'bola').map((d) => (
        <DeudaCuotas
          key={d.id}
          d={d}
          hoy={hoy}
          pagar={(monto) => abrir(dialogoPago(d, monto, hoy))}
          editar={() => formDeuda(d)}
          borrar={() => abrir({ titulo: 'Eliminar', resumen: () => `¿Eliminar la deuda "${d.nombre}"? Los pagos anotados se conservan.`, confirmar: () => db.deudas.delete(d.id!) })}
        />
      ))}
      <Card titulo={deudas.length ? undefined : 'Mis deudas'} clase="ancho" ayuda="Te avisamos desde 5 días antes de cada cuota, cada vez que abres la app. El aviso se quita solo cuando pagas. El interés no se suma solo: cuando llegue tu extracto, edita lo que te falta.">
        {!deudas.length && <span className="mut">No has agregado deudas.</span>}
        <button className="pri" onClick={() => formDeuda()}>+ Nueva deuda</button>
      </Card>
    </>
  )
}

export const dialogoPago = (d: Deuda, monto: number, hoy: string): Dialogo => ({
  titulo: `Pagar ${d.nombre}`,
  campos: [
    { id: 'monto', nombre: '¿Cuánto pagaste? (puede ser más que la cuota)', tipo: 'monto', valor: Math.min(monto, d.saldo) },
    { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: hoy }
  ],
  resumen: (v) => {
    const pago = Math.min(Number(v.monto), d.saldo)
    const quedan = d.inicio ? cuotasDeuda({ ...(d as DeudaPlan), saldo: d.saldo - pago }).filter((c) => !c.pagada) : []
    const despues = !d.inicio ? '' : !quedan.length ? ' ¡Con esto terminas la deuda!' : ` Te quedarán ${quedan.length} ${quedan.length === 1 ? 'cuota' : 'cuotas'}; la que sigue es de ${pesos(quedan[0].falta)}.`
    return `¿Registrar pago de ${pesos(pago)}? Se anotará como gasto.${despues}`
  },
  confirmar: (v) => pagarDeuda(d, Number(v.monto), v.fecha)
})

function DeudaCuotas({ d, hoy, pagar, editar, borrar }: { d: Deuda; hoy: string; pagar: (monto: number) => void; editar: () => void; borrar: () => void }) {
  const [todas, setTodas] = useState(false)
  // Mientras se le ponen fechas a una deuda antigua, todavía no hay cuotas que mostrar.
  const cuotas = d.inicio ? cuotasDeuda(d as DeudaPlan) : []
  const hechas = cuotas.filter((c) => c.pagada).length
  const siguiente = cuotas.find((c) => !c.pagada)
  const desde = siguiente ? siguiente.numero - 1 : 0
  const visibles = todas ? cuotas : cuotas.slice(desde, desde + 3)
  const calendario = d.inicio && d.saldo > 0 ? enlaceCalendario(d.nombre, d as DeudaPlan) : ''
  return (
    <Card clase="ancho">
      <div className="entre">
        <h2>{d.nombre}</h2>
        <span><Acciones nombre={d.nombre} editar={editar} borrar={borrar} /></span>
      </div>
      <Barra nombre={d.saldo > 0 ? `Has pagado ${hechas} de ${cuotas.length} cuotas` : '✓ Pagada toda'} valor={d.saldo > 0 ? `Faltan ${pesos(d.saldo)}` : ''} pct={cuotas.length ? (hechas / cuotas.length) * 100 : 0} color="var(--a2)" />
      {d.saldo > 0 && visibles.map((c) => (
        <div className="fila" key={c.numero}>
          <div>
            <b>Cuota {c.numero}</b>
            <small>{fechaLarga(c.fecha)} · <b>{pesos(c.pagada ? c.monto : c.falta)}</b></small>
            {!c.pagada && c.falta < c.monto && <small>Ya le abonaste {pesos(c.monto - c.falta)}</small>}
            {!c.pagada && c.fecha < hoy && <small className="error">Atrasada</small>}
          </div>
          {c.pagada ? <span>✓ Pagada</span> : c === siguiente ? <button className="pri" onClick={() => pagar(c.falta)}>Pagar</button> : <span className="mut">Falta</span>}
        </div>
      ))}
      {d.saldo > 0 && cuotas.length > 3 && <button className="ayuda" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Ver menos −' : `Ver las ${cuotas.length} cuotas +`}</button>}
      {calendario && (
        <>
          <a className="sec enlace" href={calendario} target="_blank" rel="noreferrer">🔔 Recordármelo en mi calendario</a>
          <small className="mut">Se abre Google Calendar. Ahí agrega la notificación "5 días antes" y toca Guardar.</small>
        </>
      )}
    </Card>
  )
}
