import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { abonarMeta, db, type Meta } from '../db'
import { avancePlan, type Cada, crearPlan, duracion, mesDe, mesesParaMeta, nombreMes, pesos, porcentaje, POR_MES, resumenMes, sumarMeses } from '../calc'
import { Acciones, Card } from '../ui'

export const DIBUJO: Record<Meta['tipo'], string> = { vivienda: '🏠', carro: '🚗', moto: '🏍️', lote: '🌳', estudio: '🎓', viaje: '✈️', emergencia: '🛟', otra: '⭐' }
const NOMBRE: Record<Cada, string> = { dia: 'Al día', semana: 'A la semana', mes: 'Al mes' }
const TOPE: Record<Cada, number> = { dia: 365, semana: 260, mes: 120 }

export default function MetaDetalle({ m, datos, abrir, volver }: { m: Meta; datos: PropsPantalla['datos']; abrir: PropsPantalla['abrir']; volver: () => void }) {
  const { hoy, movimientos } = datos
  const pct = Math.min(100, porcentaje(m.ahorrado, m.objetivo))
  const falta = Math.max(0, m.objetivo - m.ahorrado)
  const base = mesesParaMeta(m.objetivo, m.ahorrado, m.aporte ?? 0)
  const meses = base > 0 && Number.isFinite(base) ? base : 12
  const sugerido = (c: Cada) => Math.max(1, Math.min(TOPE[c], Math.round(meses * POR_MES[c])))

  const [editando, setEditando] = useState(false)
  const [cada, setCada] = useState<Cada>(m.plan?.cada ?? 'mes')
  const [cuotas, setCuotas] = useState(String(m.plan?.cuotas ?? sugerido('mes')))
  const [aviso, setAviso] = useState('')
  const n = Number(cuotas)
  const nuevo = n >= 1 && n <= TOPE[cada] && falta > 0 ? crearPlan(m.objetivo, m.ahorrado, n, cada) : null
  const termina = (cant: number, c: Cada) => duracion(Math.max(1, Math.ceil(cant / POR_MES[c])))

  const guardarPlan = () => {
    if (!nuevo) return setAviso(`Pon entre 1 y ${TOPE[cada]} cuotas.`)
    setAviso('')
    abrir({
      titulo: 'Guardar mi plan',
      resumen: () => `¿Guardar ${n} cuotas de ${pesos(nuevo.valor)}, ${NOMBRE[cada].toLowerCase()}?`,
      confirmar: async () => {
        await db.metas.update(m.id!, { plan: nuevo, aporte: Math.round(nuevo.valor * POR_MES[cada]) })
        setEditando(false)
      }
    })
  }

  const abonar = (sugerida: number) => abrir({
    titulo: `Guardé plata para ${m.nombre}`,
    campos: [
      { id: 'monto', nombre: '¿Cuánto guardaste?', tipo: 'monto', valor: sugerida || '' },
      { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: hoy }
    ],
    resumen: (v) => `¿Guardar ${pesos(Number(v.monto))}? Se anotará como ahorro del mes.`,
    confirmar: (v) => abonarMeta(m, Number(v.monto), v.fecha)
  })

  const editar = () => abrir({
    titulo: 'Editar meta',
    campos: [
      { id: 'nombre', nombre: 'Nombre', valor: m.nombre },
      { id: 'objetivo', nombre: '¿Cuánto cuesta?', tipo: 'monto', valor: m.objetivo },
      { id: 'ahorrado', nombre: '¿Cuánto llevas guardado?', tipo: 'monto', valor: m.ahorrado }
    ],
    resumen: (v) => `¿Guardar ${v.nombre}: cuesta ${pesos(Number(v.objetivo))}?${Number(v.objetivo) !== m.objetivo || Number(v.ahorrado) !== m.ahorrado ? ' Tendrás que armar las cuotas de nuevo.' : ''}`,
    confirmar: (v) => {
      const cambio = Number(v.objetivo) !== m.objetivo || Number(v.ahorrado) !== m.ahorrado
      return db.metas.update(m.id!, { nombre: v.nombre.trim(), objetivo: Number(v.objetivo), ahorrado: Number(v.ahorrado), ...(cambio && { plan: undefined }) })
    }
  })

  const borrar = () => abrir({
    titulo: 'Eliminar',
    resumen: () => `¿Eliminar la meta "${m.nombre}"? Lo ya anotado como ahorro se queda.`,
    confirmar: async () => { await db.metas.delete(m.id!); volver() }
  })

  const plan = m.plan
  const avance = plan && avancePlan(plan, m.objetivo, m.ahorrado)
  const premio = [25, 50, 75, 100].find((p) => pct < p)
  const medallas = ['🥉', '🥈', '🥇'].filter((_, i) => pct >= (i + 1) * 25).join('')

  // Lo que ya se guardó este mes para esta meta vuelve a sumar: también cuenta para la cuota.
  const mes = mesDe(hoy)
  const r = resumenMes(movimientos, mes)
  const yaGuardado = movimientos.filter((x) => x.metaId === m.id && mesDe(x.fecha) === mes).reduce((s, x) => s + x.monto, 0)
  const libre = r.disponible + yaGuardado
  const alMes = plan ? Math.round(plan.valor * POR_MES[plan.cada]) : 0
  const extra = Math.round(r.variable / 2)
  const antes = plan && extra > 0 && falta > 0 ? Math.ceil(falta / alMes) - Math.ceil(falta / (alMes + extra)) : 0

  return (
    <>
      <button className="sec ancho volver" onClick={volver}>‹ Todas mis metas</button>
      <Card titulo={`${DIBUJO[m.tipo]} ${m.nombre}`} clase="ancho centrada">
        <div className="anillo" style={{ background: `conic-gradient(var(--a2) ${pct}%, var(--line) 0)` }}>
          <div><span>{DIBUJO[m.tipo]}</span><b>{pct}%</b></div>
        </div>
        <span>Llevas <b>{pesos(m.ahorrado)}</b> de {pesos(m.objetivo)}</span>
        <span className="mut">{premio ? `${medallas} Siguiente premio al llegar a ${pesos(Math.ceil((m.objetivo * premio) / 100))}` : '🏆 ¡Lo lograste!'}</span>
        <div><Acciones nombre={m.nombre} editar={editar} borrar={borrar} /></div>
      </Card>

      {falta > 0 && (!plan || editando) && (
        <Card titulo="🎯 Arma tu plan" clase="ancho">
          <span className="mut">1. Elige cada cuánto quieres guardar.</span>
          <div className="tres">
            {(Object.keys(NOMBRE) as Cada[]).map((c) => (
              <button key={c} className={c === cada ? 'sel' : ''} aria-pressed={c === cada} onClick={() => { setCada(c); setCuotas(String(sugerido(c))); setAviso('') }}>
                {NOMBRE[c]}<b>{pesos(crearPlan(m.objetivo, m.ahorrado, sugerido(c), c).valor)}</b>
              </button>
            ))}
          </div>
          <label>2. ¿En cuántas cuotas?<input value={cuotas} inputMode="numeric" onChange={(e) => setCuotas(e.target.value.replace(/\D/g, ''))} /></label>
          {nuevo && <div className="nota">Guardas <b>{pesos(nuevo.valor)}</b> {NOMBRE[cada].toLowerCase()}. Terminas en <b>{termina(n, cada)}</b> ({nombreMes(sumarMeses(mes, Math.max(1, Math.ceil(n / POR_MES[cada])))).toLowerCase()}).</div>}
          {aviso && <span role="status" className="error">{aviso}</span>}
          <button className="pri" onClick={guardarPlan}>Guardar plan</button>
          {plan && <button className="sec" onClick={() => setEditando(false)}>Dejar como estaba</button>}
        </Card>
      )}

      {plan && avance && !editando && (
        <Card titulo={`✅ ${avance.hechas} de ${avance.total} cuotas`} clase="ancho">
          <span className="mut">Cada cuota es de {pesos(plan.valor)} {NOMBRE[plan.cada].toLowerCase()}.</span>
          <div className="cuotas" role="img" aria-label={`${avance.hechas} de ${avance.total} cuotas ahorradas`}>
            {Array.from({ length: avance.total }, (_, i) => <i key={i} className={i < avance.hechas ? 's' : i === avance.hechas ? 'sigue' : ''}>{i < avance.hechas ? '✓' : i + 1}</i>)}
          </div>
          {falta > 0 ? (
            <>
              <span>Cuotas que faltan: <b>{avance.total - avance.hechas}</b> ({pesos(falta)}).</span>
              <button className="pri" onClick={() => abonar(avance.siguiente)}>+ Guardé una cuota ({pesos(avance.siguiente)})</button>
              <button className="sec" onClick={() => abonar(0)}>Guardé otra cantidad</button>
              <button className="ayuda" onClick={() => setEditando(true)}>Cambiar mi plan</button>
            </>
          ) : <span>🎉 Completaste todas las cuotas.</span>}
        </Card>
      )}

      {plan && falta > 0 && (
        <Card titulo="🤔 ¿Te alcanza?" clase="ancho">
          <div className="nota">
            {!r.ingresos ? 'Anota la plata que te entra y te digo si te alcanza.'
              : libre >= alMes ? <>✅ <b>Sí.</b> Este mes te quedan {pesos(libre)} y tu plan pide {pesos(alMes)} al mes.</>
                : <>⚠️ <b>Va justo.</b> Este mes te quedan {pesos(libre)} y tu plan pide {pesos(alMes)} al mes. Puedes poner más cuotas.</>}
          </div>
        </Card>
      )}
      {antes > 0 && (
        <Card titulo="🚀 Llega antes" clase="ancho">
          <span>Este mes llevas <b>{pesos(r.variable)} en gustos</b>. Si cada mes guardas {pesos(extra)} de eso, la logras <b>{duracion(antes)} antes</b>.</span>
        </Card>
      )}
    </>
  )
}
