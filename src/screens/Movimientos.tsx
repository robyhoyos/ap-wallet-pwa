import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { borrarMov, db, anotarFijos, type Fijo, type Mov } from '../db'
import { type Clase, fechaDelMes, mesDe, nombreMes, pesos, sumarMeses } from '../calc'
import { Acciones, Card, Fila, Tarjetas, type Campo, type Valores } from '../ui'

const CLASES: [string, string, string][] = [
  ['fijo', '🏠 Obligatorio (gasto fijo)', 'Lo pagas sí o sí: arriendo, luz, agua, cuotas.'],
  ['variable', '🍦 Gusto (gasto variable)', 'Puedes dejarlo: salidas, antojos, ropa extra.'],
  ['ahorro', '🐷 Ahorro', 'Plata que guardas para una meta.']
]
const nombreClase = { fijo: 'Obligatorio', variable: 'Gusto', ahorro: 'Ahorro' }
const VACIO = { desc: '', monto: '', clase: 'fijo' as Clase, repite: false }

export default function Movimientos({ datos, tab, abrir }: PropsPantalla) {
  const { movimientos, fijos, hoy } = datos
  const perfil = datos.perfil.id!
  const [mes, setMes] = useState(mesDe(hoy))
  const tipo = tab === 2 ? 'ingreso' : 'gasto'
  const [nuevo, setNuevo] = useState(VACIO)
  const [aviso, setAviso] = useState('')
  const palabra = tipo === 'gasto' ? 'gasto' : 'ingreso'

  const formMov = (m?: Mov) => {
    const ligado = m?.deudaId || m?.metaId
    const campos: Campo[] = [
      { id: 'desc', nombre: tipo === 'gasto' ? '¿En qué gastaste?' : '¿De dónde llegó la plata?', valor: m?.desc },
      // El monto de un pago ligado a deuda o meta se corrige borrándolo y registrándolo de nuevo.
      ...(ligado ? [] : [{ id: 'monto', nombre: '¿Cuánto?', tipo: 'monto' as const, valor: m?.monto }]),
      { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: m?.fecha ?? (mes === mesDe(hoy) ? hoy : fechaDelMes(mes, 1)) },
      ...(tipo === 'gasto' && !ligado ? [{ id: 'clase', nombre: '¿Qué tipo de gasto es?', tipo: 'tarjetas' as const, opciones: CLASES, valor: m?.clase }] : [])
    ]
    abrir({
      titulo: m ? `Editar ${palabra}` : `Anotar ${palabra}`,
      campos,
      resumen: (v) => `¿Confirmas ${v.desc} por ${pesos(Number(v.monto ?? m!.monto))}?`,
      confirmar: async (v) => {
        const nuevo = { perfil, tipo, desc: v.desc.trim(), monto: Number(v.monto ?? m!.monto), fecha: v.fecha, clase: (v.clase ?? m?.clase ?? 'fijo') as Clase } as const
        if (m) await db.movimientos.update(m.id!, nuevo)
        else await db.movimientos.add(nuevo)
        setMes(mesDe(v.fecha))
      }
    })
  }

  const formFijo = (f?: Fijo) => abrir({
    titulo: f ? 'Editar pago de cada mes' : 'Nuevo pago de cada mes',
    campos: [
      { id: 'desc', nombre: '¿Qué es?', valor: f?.desc },
      { id: 'monto', nombre: '¿Cuánto?', tipo: 'monto', valor: f?.monto },
      { id: 'tipo', nombre: 'Es un', tipo: 'opciones', opciones: [['gasto', 'Gasto'], ['ingreso', 'Ingreso']], valor: f?.tipo },
      { id: 'dia', nombre: '¿Qué día del mes? (1 a 31)', tipo: 'numero', valor: f?.dia }
    ],
    resumen: (v) => `¿Anotar ${v.desc} por ${pesos(Number(v.monto))} cada día ${v.dia}?`,
    confirmar: async (v: Valores) => {
      const dia = Number(v.dia)
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new Error('El día debe estar entre 1 y 31.')
      const base = { perfil, desc: v.desc.trim(), monto: Number(v.monto), tipo: v.tipo as Fijo['tipo'], dia, clase: 'fijo' as const }
      if (f) await db.fijos.update(f.id!, base)
      else await db.fijos.add({ ...base, desde: mesDe(hoy) })
      await anotarFijos(perfil)
    }
  })

  const borrar = (nombre: string, accion: () => Promise<unknown>) =>
    abrir({ titulo: 'Eliminar', resumen: () => `¿Eliminar "${nombre}"? No se puede deshacer.`, confirmar: accion })

  function guardarGasto() {
    const desc = nuevo.desc.trim()
    const monto = Number(nuevo.monto)
    if (!desc || !monto) return setAviso('Escribe en qué gastaste y cuánto.')
    setAviso('')
    abrir({
      titulo: 'Anotar gasto',
      resumen: () => `¿Anotar ${desc} por ${pesos(monto)}${nuevo.repite ? ' y repetirlo cada mes' : ''}?`,
      confirmar: async () => {
        const base = { perfil, tipo: 'gasto' as const, desc, monto, clase: nuevo.clase }
        await db.transaction('rw', db.movimientos, db.fijos, async () => {
          await db.movimientos.add({ ...base, fecha: hoy })
          if (nuevo.repite) await db.fijos.add({ ...base, dia: Number(hoy.slice(8)), desde: mesDe(hoy), ultimo: mesDe(hoy) })
        })
        setNuevo(VACIO)
        setAviso('Anotado ✓')
      }
    })
  }

  if (tab === 0) {
    const ultimos = movimientos.filter((m) => m.tipo === 'gasto').sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id! - a.id!).slice(0, 4)
    return (
      <>
        <Card titulo="Anotar un gasto">
          <label>¿En qué gastaste?<input value={nuevo.desc} placeholder="Ej: Mercado" onChange={(e) => setNuevo({ ...nuevo, desc: e.target.value })} /></label>
          <label>¿Cuánto?<input value={nuevo.monto} inputMode="numeric" placeholder="Ej: 50000" onChange={(e) => setNuevo({ ...nuevo, monto: e.target.value.replace(/\D/g, '') })} />{nuevo.monto && <small className="mut">{pesos(Number(nuevo.monto))}</small>}</label>
          <fieldset>
            <legend>¿Qué tipo de gasto es?</legend>
            <Tarjetas opciones={CLASES} valor={nuevo.clase} elegir={(c) => setNuevo({ ...nuevo, clase: c as Clase })} />
          </fieldset>
          <label className="interruptor">
            <span><b>¿Se repite cada mes?</b><br /><span className="mut">La app lo anota por ti.</span></span>
            <input type="checkbox" role="switch" checked={nuevo.repite} onChange={(e) => setNuevo({ ...nuevo, repite: e.target.checked })} />
          </label>
          {aviso && <span role="status">{aviso}</span>}
          <button className="pri" onClick={guardarGasto}>Guardar</button>
        </Card>
        <Card titulo="Lo último que anotaste">
          {ultimos.map((m) => <Fila key={m.id} titulo={m.desc} detalle={`${nombreClase[m.clase]} · ${m.fecha.slice(8)} ${nombreMes(mesDe(m.fecha), true)}`} valor={pesos(m.monto)} />)}
          {!ultimos.length && <span className="mut">Aquí verás tus gastos.</span>}
        </Card>
      </>
    )
  }

  if (tab === 3) {
    return (
      <Card titulo="Lo que se repite cada mes" clase="ancho" ayuda="Son pagos o ingresos que llegan todos los meses, como el arriendo o tu sueldo. La app los anota sola cuando llega el día. Si borras uno, lo ya anotado se queda.">
        {fijos.map((f) => (
          <Fila key={f.id} titulo={f.desc} detalle={`Día ${f.dia} · ${f.tipo === 'gasto' ? 'Gasto' : 'Ingreso'}`} valor={pesos(f.monto)}>
            <Acciones nombre={f.desc} editar={() => formFijo(f)} borrar={() => borrar(f.desc, () => db.fijos.delete(f.id!))} />
          </Fila>
        ))}
        {!fijos.length && <span className="mut">Agrega el arriendo, los servicios o tu sueldo.</span>}
        <button className="pri" onClick={() => formFijo()}>+ Agregar</button>
      </Card>
    )
  }

  const lista = movimientos.filter((m) => m.tipo === tipo && mesDe(m.fecha) === mes).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id! - a.id!)
  return (
    <Card clase="ancho">
      <div className="entre">
        <button className="sec" aria-label="Mes anterior" onClick={() => setMes(sumarMeses(mes, -1))}>‹</button>
        <h2>{nombreMes(mes)}</h2>
        <button className="sec" aria-label="Mes siguiente" onClick={() => setMes(sumarMeses(mes, 1))}>›</button>
      </div>
      <div className="display grande">{pesos(lista.reduce((s, m) => s + m.monto, 0))}</div>
      {lista.map((m) => (
        <Fila key={m.id} titulo={m.desc} detalle={`${m.fecha.slice(8)} ${nombreMes(mes, true)}${tipo === 'gasto' ? ` · ${nombreClase[m.clase]}` : ''}`} valor={pesos(m.monto)}>
          <Acciones nombre={m.desc} editar={() => formMov(m)} borrar={() => borrar(m.desc, () => borrarMov(m))} />
        </Fila>
      ))}
      {!lista.length && <span className="mut">No hay {palabra}s en este mes.</span>}
      <button className="pri" onClick={() => formMov()}>+ Anotar {palabra}</button>
    </Card>
  )
}
