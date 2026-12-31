import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { borrarMov, db, anotarFijos, type Fijo, type Mov } from '../db'
import { type Clase, fechaDelMes, mesDe, nombreMes, pesos, sumarMeses } from '../calc'
import { Acciones, Card, Fila, type Campo, type Valores } from '../ui'

const CLASES: [string, string][] = [['variable', 'Variable (gustos)'], ['fijo', 'Fijo (necesario)'], ['ahorro', 'Ahorro']]
const nombreClase = { fijo: 'Fijo', variable: 'Variable', ahorro: 'Ahorro' }

export default function Movimientos({ datos, tab, abrir }: PropsPantalla) {
  const { movimientos, fijos, hoy } = datos
  const perfil = datos.perfil.id!
  const [mes, setMes] = useState(mesDe(hoy))
  const tipo = tab === 1 ? 'ingreso' : 'gasto'
  const palabra = tipo === 'gasto' ? 'gasto' : 'ingreso'

  const formMov = (m?: Mov) => {
    const ligado = m?.deudaId || m?.metaId
    const campos: Campo[] = [
      { id: 'desc', nombre: 'Descripción', valor: m?.desc },
      // El monto de un pago ligado a deuda o meta se corrige borrándolo y registrándolo de nuevo.
      ...(ligado ? [] : [{ id: 'monto', nombre: 'Monto', tipo: 'monto' as const, valor: m?.monto }]),
      { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: m?.fecha ?? (mes === mesDe(hoy) ? hoy : fechaDelMes(mes, 1)) },
      ...(tipo === 'gasto' && !ligado ? [{ id: 'clase', nombre: 'Tipo de gasto', tipo: 'opciones' as const, opciones: CLASES, valor: m?.clase }] : [])
    ]
    abrir({
      titulo: m ? `Editar ${palabra}` : `Registrar ${palabra}`,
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
    titulo: f ? 'Editar fijo' : 'Nuevo fijo',
    campos: [
      { id: 'desc', nombre: 'Descripción', valor: f?.desc },
      { id: 'monto', nombre: 'Monto', tipo: 'monto', valor: f?.monto },
      { id: 'tipo', nombre: 'Es un', tipo: 'opciones', opciones: [['gasto', 'Gasto'], ['ingreso', 'Ingreso']], valor: f?.tipo },
      { id: 'dia', nombre: 'Día del mes (1 a 31)', tipo: 'numero', valor: f?.dia }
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

  if (tab === 2) {
    return (
      <Card titulo="Cada mes" clase="ancho" ayuda="Se anotan solos cuando llega el día. Borrar un fijo no borra lo ya anotado.">
        {fijos.map((f) => (
          <Fila key={f.id} titulo={f.desc} detalle={`Día ${f.dia} · ${f.tipo === 'gasto' ? 'Gasto' : 'Ingreso'}`} valor={pesos(f.monto)}>
            <Acciones nombre={f.desc} editar={() => formFijo(f)} borrar={() => borrar(f.desc, () => db.fijos.delete(f.id!))} />
          </Fila>
        ))}
        {!fijos.length && <span className="mut">Agrega arriendo, servicios o tu salario.</span>}
        <button className="pri" onClick={() => formFijo()}>+ Nuevo fijo</button>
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
      <button className="pri" onClick={() => formMov()}>+ Registrar {palabra}</button>
    </Card>
  )
}
