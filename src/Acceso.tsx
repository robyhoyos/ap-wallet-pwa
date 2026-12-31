import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { decidir, entrarAdmin, type Estado, ficha, listar, olvidarPase, pase, pedirAcceso, type Solicitud } from './acceso'

/** Solo deja ver la app a las personas que el administrador aprobó. */
export function Puerta({ id, salir, children }: { id: number; salir: () => void; children: ReactNode }) {
  const [listo, setListo] = useState(false)
  const estado = useLiveQuery(async () => (listo ? (await db.perfiles.get(id))?.acceso ?? 'pendiente' : undefined), [id, listo])
  const [aviso, setAviso] = useState('')

  const revisar = useCallback(async (tocado = false) => {
    setAviso('Revisando…')
    try {
      await pedirAcceso(id)
      // Si tocó el botón, se le responde para que vea que sí pasó algo.
      setAviso(tocado ? `✓ Ya se envió la solicitud. Todavía falta que la aprueben (revisado a las ${new Date().toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}).` : '')
    } catch {
      setAviso('No hay conexión. Necesitas internet solo para que te aprueben.')
    }
  }, [id])
  useEffect(() => { ficha(id).then(() => { setListo(true); revisar() }) }, [id, revisar])

  if (!estado) return null
  if (estado === 'aprobado') return children
  return (
    <main className="espera">
      <div className="card">
        <img src="/icon.svg" alt="" width="64" height="64" />
        <h1>{estado === 'rechazado' ? 'No te dieron entrada' : 'Falta que te aprueben'}</h1>
        <span className="mut">{estado === 'rechazado' ? 'Habla con el administrador de la app.' : 'Ya enviamos tu solicitud. Cuando el administrador diga que sí, toca "Revisar".'}</span>
        {aviso && estado !== 'rechazado' && <span role="status" className="nota">{aviso}</span>}
        <button className="pri" onClick={() => revisar(true)}>Revisar</button>
        <button onClick={salir}>Cerrar sesión</button>
      </div>
    </main>
  )
}

/** Lista de solicitudes, solo para el dueño. Si la app se cerró, vuelve a pedir su contraseña. */
export function Admin({ correo }: { correo: string }) {
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [lista, setLista] = useState<Solicitud[]>([])
  const [cambios, setCambios] = useState<Record<number, Estado>>({})
  const [aviso, setAviso] = useState('')
  const fallo = (e: unknown) => setAviso(e instanceof Error ? e.message : 'No se pudo.')

  const cargar = useCallback(async (t: string) => {
    setLista(await listar(t))
    setToken(t)
  }, [])
  useEffect(() => { if (pase()) cargar(pase()).catch(olvidarPase) }, [cargar])

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setAviso('')
    try {
      await cargar(await entrarAdmin(correo, password))
      setPassword('')
    } catch (err) { fallo(err) }
  }

  async function guardar() {
    if (!window.confirm('¿Guardar estos cambios?')) return
    try {
      for (const [id, estado] of Object.entries(cambios)) await decidir(token, Number(id), estado)
      setLista(await listar(token))
      setCambios({})
      setAviso('Guardado ✓')
    } catch (err) { fallo(err) }
  }

  if (!token) {
    return (
      <form className="admin" onSubmit={entrar}>
        <b>Confirma que eres tú</b>
        <span className="mut">Escribe la contraseña de Ransound de {correo}.</span>
        <input type="password" aria-label="Contraseña del administrador" placeholder="Contraseña" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {aviso && <div className="error" role="alert">{aviso}</div>}
        <button className="pri" type="submit">Ver solicitudes</button>
      </form>
    )
  }
  return (
    <div className="admin">
      {lista.length === 0 && <span className="mut">Nadie ha pedido entrar todavía.</span>}
      {lista.map((s) => {
        const elegido = cambios[s.id] ?? s.estado
        return (
          <div key={s.id} className="solicitud">
            <span><b>{s.nombre}</b><small className="mut">{s.creada.slice(0, 10)} · {s.estado}</small></span>
            {([['aprobado', 'Sí'], ['rechazado', 'No']] as const).map(([v, t]) => (
              <button key={v} className={`sec ${elegido === v ? 'sel' : ''}`} aria-pressed={elegido === v} onClick={() => setCambios({ ...cambios, [s.id]: v })}>{t}</button>
            ))}
          </div>
        )
      })}
      {aviso && <span role="status">{aviso}</span>}
      <button className="pri" disabled={!Object.keys(cambios).length} onClick={guardar}>Guardar</button>
    </div>
  )
}
