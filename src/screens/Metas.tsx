import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { abonarMeta, db, type Meta } from '../db'
import { duracion, mesDe, mesesParaMeta, nombreMes, pesos, porcentaje, sumarMeses } from '../calc'
import { Acciones, Barra, Card } from '../ui'

export default function Metas({ datos, tab, abrir }: PropsPantalla) {
  const { metas, hoy } = datos
  const perfil = datos.perfil.id!
  const [aporte, setAporte] = useState(400_000)
  const [elegida, setElegida] = useState<number>()

  const formMeta = (tipo: Meta['tipo'], m?: Meta) => abrir({
    titulo: m ? 'Editar meta' : 'Nueva meta',
    campos: [
      { id: 'nombre', nombre: 'Nombre', valor: m?.nombre ?? (tipo === 'vivienda' ? 'Cuota inicial vivienda' : tipo === 'emergencia' ? 'Fondo de emergencia' : '') },
      { id: 'objetivo', nombre: tipo === 'vivienda' ? 'Cuota inicial que necesitas' : 'Meta a juntar', tipo: 'monto', valor: m?.objetivo },
      { id: 'ahorrado', nombre: 'Ya tienes ahorrado', tipo: 'monto', valor: m?.ahorrado ?? 0 }
    ],
    resumen: (v) => `¿Guardar ${v.nombre}: meta ${pesos(Number(v.objetivo))}, llevas ${pesos(Number(v.ahorrado))}?`,
    confirmar: async (v) => {
      const nueva = { perfil, tipo, nombre: v.nombre.trim(), objetivo: Number(v.objetivo), ahorrado: Number(v.ahorrado) }
      if (m) await db.metas.update(m.id!, nueva)
      else await db.metas.add(nueva)
    }
  })

  const abonar = (m: Meta) => abrir({
    titulo: `Abonar a ${m.nombre}`,
    campos: [
      { id: 'monto', nombre: 'Monto', tipo: 'monto' },
      { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: hoy }
    ],
    resumen: (v) => `¿Abonar ${pesos(Number(v.monto))}? Se anotará como ahorro del mes.`,
    confirmar: (v) => abonarMeta(m, Number(v.monto), v.fecha)
  })

  const tarjeta = (m: Meta) => (
    <Card key={m.id} titulo={m.nombre} clase="ancho">
      <div className="display grande">{pesos(m.ahorrado)}</div>
      <Barra nombre={`de ${pesos(m.objetivo)}`} valor={`${porcentaje(m.ahorrado, m.objetivo)}%`} pct={porcentaje(m.ahorrado, m.objetivo)} color={m.tipo === 'vivienda' ? 'var(--a2)' : undefined} />
      <div className="entre">
        <button className="pri" onClick={() => abonar(m)}>+ Abonar</button>
        <span>
          <Acciones nombre={m.nombre} editar={() => formMeta(m.tipo, m)} borrar={() => abrir({ titulo: 'Eliminar', resumen: () => `¿Eliminar la meta "${m.nombre}"? Los abonos anotados se conservan.`, confirmar: () => db.metas.delete(m.id!) })} />
        </span>
      </div>
    </Card>
  )

  if (tab === 2) {
    const meta = metas.find((m) => m.id === elegida) ?? metas[0]
    if (!meta) return <Card titulo="Simulador" clase="ancho"><span className="mut">Crea una meta para simular cuándo la logras.</span></Card>
    const n = mesesParaMeta(meta.objetivo, meta.ahorrado, aporte)
    return (
      <Card titulo="¿Cuándo llego a mi meta?" clase="ancho" ayuda="Cálculo sin rendimientos ni cambios de precio.">
        <select aria-label="Meta" value={meta.id} onChange={(e) => setElegida(Number(e.target.value))}>
          {metas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
        </select>
        <label>
          <span>Ahorro al mes: <b>{pesos(aporte)}</b></span>
          <input type="range" min={50_000} max={3_000_000} step={50_000} value={aporte} onChange={(e) => setAporte(Number(e.target.value))} />
        </label>
        <div className="display grande">{n === 0 ? '¡Meta lograda!' : duracion(n)}</div>
        {n > 0 && <span className="mut">Llegarías en {nombreMes(sumarMeses(mesDe(hoy), n))}</span>}
      </Card>
    )
  }

  const tipos: Meta['tipo'][] = tab === 0 ? ['vivienda'] : ['emergencia', 'otra']
  const lista = metas.filter((m) => tipos.includes(m.tipo))
  return (
    <>
      {lista.map(tarjeta)}
      <Card clase="ancho" ayuda={tab === 0 ? 'La cuota inicial suele ser una parte del valor de la vivienda (a menudo 20% a 30%). Confírmalo con tu banco.' : 'Ahorro para imprevistos: se recomienda cubrir al menos 3 meses de gastos fijos.'}>
        <div className="entre">
          {tab === 0 ? <button className="pri" onClick={() => formMeta('vivienda')}>+ Meta de vivienda</button> : (
            <>
              <button className="pri" onClick={() => formMeta('emergencia')}>+ Fondo de emergencia</button>
              <button className="sec" onClick={() => formMeta('otra')}>+ Otra meta</button>
            </>
          )}
        </div>
      </Card>
      {tab === 0 && (
        <Card titulo="Subsidios" clase="ancho">
          <span>Consulta los requisitos en tu caja de compensación. Los programas cambian: verifica la convocatoria vigente antes de contar con ellos.</span>
        </Card>
      )}
    </>
  )
}
