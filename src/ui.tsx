import { type FormEvent, type ReactNode, useState } from 'react'
import { pesos } from './calc'

const RUTAS = {
  inicio: 'M3 11l9-8 9 8M5 10v10h14V10',
  mov: 'M7 4v16M7 4L3 8M7 4l4 4M17 20V4M17 20l-4-4M17 20l4-4',
  deudas: 'M3 6h18v12H3zM3 10h18',
  metas: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
  cita: 'M4 5h16v15H4zM8 3v4M16 3v4M4 10h16',
  ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  casa: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  carro: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2',
  moto: 'M5 19a3 3 0 100-6 3 3 0 000 6zM19 19a3 3 0 100-6 3 3 0 000 6zM5 16l5-6h5l4 6M13 6h3l1 4',
  lote: 'M4 20L7 5l13 2-3 13zM9 13h7',
  estudio: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5',
  viaje: 'M10 4l2 6 8 2-8 2-2 6-1-7-6-1 6-1z',
  emergencia: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 8v6M9 11h6',
  otra: 'M12 5v14M5 12h14',
  editar: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
  borrar: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'
}
export type NombreIcono = keyof typeof RUTAS

export const Icono = ({ n, t = 20 }: { n: NombreIcono; t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={RUTAS[n]} />
  </svg>
)

export function Card({ titulo, clase = '', ayuda, children }: { titulo?: string; clase?: string; ayuda?: string; children?: ReactNode }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <section className={`card ${clase}`}>
      {titulo && <h2>{titulo}</h2>}
      {children}
      {ayuda && (
        <>
          <button type="button" className="ayuda" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
            ¿Qué es esto? {abierta ? '−' : '+'}
          </button>
          {abierta && <div className="nota">{ayuda}</div>}
        </>
      )}
    </section>
  )
}

export function Barra({ nombre, valor, pct, color }: { nombre: string; valor: string; pct: number; color?: string }) {
  return (
    <div>
      <div className="entre"><span>{nombre}</span><b>{valor}</b></div>
      <div className="bar"><div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} /></div>
    </div>
  )
}

export function Fila({ titulo, detalle, valor, children }: { titulo: string; detalle?: string; valor?: string; children?: ReactNode }) {
  return (
    <div className="fila">
      <div><b>{titulo}</b>{detalle && <small>{detalle}</small>}</div>
      {valor && <b>{valor}</b>}
      {children}
    </div>
  )
}

export const Acciones = ({ nombre, editar, borrar }: { nombre: string; editar?: () => void; borrar: () => void }) => (
  <>
    {editar && <button className="icono" aria-label={`Editar ${nombre}`} onClick={editar}><Icono n="editar" /></button>}
    <button className="icono" aria-label={`Eliminar ${nombre}`} onClick={borrar}><Icono n="borrar" /></button>
  </>
)

export function Tarjetas({ opciones, valor, elegir }: { opciones: [string, string, string?][]; valor: string; elegir: (v: string) => void }) {
  return (
    <div className="tarjetas">
      {opciones.map(([id, titulo, texto]) => (
        <button key={id} type="button" className={`opcion ${valor === id ? 'sel' : ''}`} aria-pressed={valor === id} onClick={() => elegir(id)}>
          <b>{titulo}</b>
          {texto && <span>{texto}</span>}
        </button>
      ))}
    </div>
  )
}

export interface Campo {
  id: string
  nombre: string
  tipo?: 'texto' | 'monto' | 'numero' | 'fecha' | 'opciones' | 'tarjetas'
  opciones?: [string, string, string?][]
  valor?: string | number
  opcional?: boolean
}
export type Valores = Record<string, string>
export interface Dialogo {
  titulo: string
  campos?: Campo[]
  /** Adelanto que se ve mientras se llena. */
  vista?: (v: Valores) => string
  /** Texto de la confirmación. */
  resumen: (v: Valores) => string
  confirmar: (v: Valores) => unknown
}

const limpiar = (v: string, tipo?: Campo['tipo']) =>
  tipo === 'monto' ? v.replace(/\D/g, '') : tipo === 'numero' ? v.replace(/[^\d.]/g, '') : v

/** Todo cambio pasa por: llenar → Guardar → confirmar. */
export function Modal({ d, cerrar }: { d: Dialogo; cerrar: () => void }) {
  const campos = d.campos ?? []
  const [v, setV] = useState<Valores>(() => Object.fromEntries(campos.map((c) => [c.id, String(c.valor ?? c.opciones?.[0][0] ?? '')])))
  const [paso, setPaso] = useState<1 | 2>(campos.length ? 1 : 2)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  function guardar(e: FormEvent) {
    e.preventDefault()
    const falta = campos.find((c) => !c.opcional && (v[c.id].trim() === '' || (c.tipo === 'monto' && !c.id.startsWith('ahorrado') && Number(v[c.id]) <= 0)))
    if (falta) return setError(`Completa: ${falta.nombre}.`)
    setError('')
    setPaso(2)
  }

  async function confirmar() {
    if (ocupado) return
    setOcupado(true)
    try {
      await d.confirmar(v)
      cerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
      setOcupado(false)
    }
  }

  return (
    <div className="velo" role="dialog" aria-modal="true" aria-label={d.titulo} onKeyDown={(e) => e.key === 'Escape' && cerrar()}>
      <form className="card" onSubmit={guardar} noValidate>
        <h2>{d.titulo}</h2>
        {paso === 1 ? (
          <>
            {campos.map((c, i) => c.tipo === 'tarjetas' ? (
              <fieldset key={c.id}>
                <legend>{c.nombre}</legend>
                <Tarjetas opciones={c.opciones!} valor={v[c.id]} elegir={(x) => setV({ ...v, [c.id]: x })} />
              </fieldset>
            ) : (
              <label key={c.id}>
                {c.nombre}
                {c.tipo === 'opciones' ? (
                  <select value={v[c.id]} onChange={(e) => setV({ ...v, [c.id]: e.target.value })}>
                    {c.opciones!.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
                  </select>
                ) : (
                  <input
                    autoFocus={i === 0}
                    type={c.tipo === 'fecha' ? 'date' : 'text'}
                    inputMode={c.tipo === 'monto' ? 'numeric' : c.tipo === 'numero' ? 'decimal' : undefined}
                    value={v[c.id]}
                    onChange={(e) => setV({ ...v, [c.id]: limpiar(e.target.value, c.tipo) })}
                  />
                )}
                {c.tipo === 'monto' && v[c.id] && <small className="mut">{pesos(Number(v[c.id]))}</small>}
              </label>
            ))}
            {d.vista?.(v) && <div className="nota" aria-live="polite">{d.vista(v)}</div>}
            <button className="pri" type="submit">Guardar</button>
          </>
        ) : (
          <>
            <div>{d.resumen(v)}</div>
            <button className="pri" type="button" autoFocus disabled={ocupado} onClick={confirmar}>Sí, confirmar</button>
          </>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="sec" type="button" onClick={cerrar}>Cancelar</button>
      </form>
    </div>
  )
}
