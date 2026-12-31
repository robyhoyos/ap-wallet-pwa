import type { PropsPantalla } from '../App'
import { db, type Cita as TCita, type Compromiso } from '../db'
import { nombreMes } from '../calc'
import { Acciones, Card, Fila } from '../ui'

export default function Cita({ datos, tab, abrir }: PropsPantalla) {
  const { compromisos, citas, hoy } = datos
  const perfil = datos.perfil.id!
  const borrar = (nombre: string, accion: () => Promise<unknown>) =>
    abrir({ titulo: 'Eliminar', resumen: () => `¿Eliminar "${nombre}"?`, confirmar: accion })

  const formCompromiso = (c?: Compromiso) => abrir({
    titulo: c ? 'Editar acuerdo' : 'Nuevo acuerdo',
    campos: [{ id: 'texto', nombre: 'Acuerdo', valor: c?.texto }, { id: 'quien', nombre: 'Responsable', valor: c?.quien ?? datos.perfil.nombre }],
    resumen: (v) => `¿Guardar "${v.texto}" a cargo de ${v.quien}?`,
    confirmar: (v) => c ? db.compromisos.update(c.id!, { texto: v.texto, quien: v.quien }) : db.compromisos.add({ perfil, texto: v.texto, quien: v.quien, hecho: false })
  })

  const fecha = (f: string) => `${f.slice(8)} de ${nombreMes(f.slice(0, 7))}`
  const formCita = (c?: TCita) => abrir({
    titulo: c ? 'Editar reunión' : 'Programar reunión',
    campos: [{ id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: c?.fecha ?? hoy }, { id: 'lugar', nombre: 'Lugar', valor: c?.lugar ?? 'En casa' }, { id: 'tema', nombre: 'Tema', valor: c?.tema }],
    resumen: (v) => `¿Guardar la reunión del ${fecha(v.fecha)}?`,
    confirmar: (v) => {
      const nueva = { perfil, fecha: v.fecha, lugar: v.lugar, tema: v.tema }
      return c ? db.citas.update(c.id!, nueva) : db.citas.add(nueva)
    }
  })

  if (tab === 1) {
    const lista = [...citas].sort((a, b) => a.fecha.localeCompare(b.fecha))
    return (
      <Card titulo="Reuniones" clase="ancho">
        {lista.map((c) => (
          <Fila key={c.id} titulo={c.tema} detalle={`${fecha(c.fecha)} · ${c.lugar}${c.fecha < hoy ? ' · ya pasó' : ''}`}>
            <Acciones nombre={c.tema} editar={() => formCita(c)} borrar={() => borrar(c.tema, () => db.citas.delete(c.id!))} />
          </Fila>
        ))}
        {!lista.length && <span className="mut">No hay reuniones programadas.</span>}
        <button className="pri" onClick={() => formCita()}>+ Programar reunión</button>
      </Card>
    )
  }

  return (
    <Card titulo="Acuerdos" clase="ancho" ayuda="Una reunión corta al mes para revisar juntos cómo van.">
      {compromisos.map((c) => (
        <Fila key={c.id} titulo={c.texto} detalle={c.quien}>
          <button className={`sec ${c.hecho ? 'sel' : ''}`} onClick={() => abrir({ titulo: c.texto, resumen: () => (c.hecho ? '¿Marcar como pendiente?' : '¿Marcar como hecho?'), confirmar: () => db.compromisos.update(c.id!, { hecho: !c.hecho }) })}>
            {c.hecho ? 'Hecho ✓' : 'Marcar'}
          </button>
          <Acciones nombre={c.texto} editar={() => formCompromiso(c)} borrar={() => borrar(c.texto, () => db.compromisos.delete(c.id!))} />
        </Fila>
      ))}
      {!compromisos.length && <span className="mut">Aún no hay acuerdos.</span>}
      <button className="pri" onClick={() => formCompromiso()}>+ Nuevo acuerdo</button>
    </Card>
  )
}
