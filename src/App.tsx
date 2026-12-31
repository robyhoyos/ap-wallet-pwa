import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { anotarFijos, completarDeudas, db } from './db'
import { isoLocal } from './calc'
import { Icono, Modal, type Dialogo, type NombreIcono } from './ui'
import Login, { PALETAS } from './Login'
import { Puerta } from './Acceso'
import { esCorreoDueno, olvidarPase } from './acceso'
import Inicio from './screens/Inicio'
import Movimientos from './screens/Movimientos'
import Deudas from './screens/Deudas'
import Metas from './screens/Metas'
import Cita from './screens/Cita'
import Ajustes from './screens/Ajustes'

export type Seccion = 'inicio' | 'mov' | 'deudas' | 'metas' | 'cita' | 'ajustes'
export interface PropsPantalla {
  datos: Datos
  tab: number
  abrir: (d: Dialogo) => void
  ir: (s: Seccion, tab?: number) => void
}

const SECCIONES: Record<Seccion, { titulo: string; corto?: string; tabs: string[]; pantalla: (p: PropsPantalla) => React.ReactNode }> = {
  inicio: { titulo: 'Inicio', tabs: ['Resumen', 'Alertas'], pantalla: Inicio },
  mov: { titulo: 'Movimientos', corto: 'Gastos', tabs: ['Anotar gasto', 'Mis gastos', 'Ingresos', 'Cada mes'], pantalla: Movimientos },
  deudas: { titulo: 'Deudas', tabs: ['Mis deudas', 'Cómo salir', '¿Debo mucho?'], pantalla: Deudas },
  metas: { titulo: 'Metas', tabs: ['Mis metas'], pantalla: Metas },
  cita: { titulo: 'Reunión en familia', tabs: ['Acuerdos', 'Próxima reunión'], pantalla: Cita },
  ajustes: { titulo: 'Ajustes', tabs: ['Copia de seguridad', 'Perfil', 'Aprobar personas'], pantalla: Ajustes }
}
const ORDEN = Object.keys(SECCIONES) as Seccion[]
const GRUPOS: [string, Seccion[]][] = [['Día a día', ['inicio', 'mov']], ['Planear', ['deudas', 'metas']], ['Familia y cuenta', ['cita', 'ajustes']]]

function leer(almacen: () => Storage, clave: string) {
  try { return almacen().getItem(clave) } catch { return null }
}
function escribir(almacen: () => Storage, clave: string, valor: string | null) {
  try { valor === null ? almacen().removeItem(clave) : almacen().setItem(clave, valor) } catch { /* sin almacenamiento */ }
}

function useDatos(id: number) {
  return useLiveQuery(async () => {
    const perfil = await db.perfiles.get(id)
    const q = { perfil: id }
    return {
      perfil,
      movimientos: await db.movimientos.where(q).toArray(),
      fijos: await db.fijos.where(q).toArray(),
      deudas: await db.deudas.where(q).toArray(),
      metas: await db.metas.where(q).toArray(),
      compromisos: await db.compromisos.where(q).toArray(),
      citas: await db.citas.where(q).toArray(),
      hoy: isoLocal(new Date())
    }
  }, [id])
}
type Cargados = NonNullable<ReturnType<typeof useDatos>>
export type Datos = Cargados & { perfil: NonNullable<Cargados['perfil']> }

export default function App() {
  const [id, setId] = useState<number | null>(() => Number(leer(() => sessionStorage, 'perfil')) || null)
  const [paleta, setPaletaEstado] = useState(() => leer(() => localStorage, 'paleta') ?? 'noche')
  const setPaleta = (p: string) => { setPaletaEstado(p); escribir(() => localStorage, 'paleta', p) }
  const sesion = (n: number | null) => { setId(n); escribir(() => sessionStorage, 'perfil', n === null ? null : String(n)) }

  useEffect(() => {
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', paleta === 'nube' ? '#F5F6FC' : paleta === 'lima' ? '#0E0F10' : '#0A0B14')
  }, [paleta])

  return (
    <div className={`ap ${paleta}`}>
      {id === null
        ? <Login paleta={paleta} dentro={sesion} />
        : <Puerta key={id} id={id} salir={() => sesion(null)}><Panel id={id} paleta={paleta} setPaleta={setPaleta} salir={() => sesion(null)} /></Puerta>}
    </div>
  )
}

function Panel({ id, paleta, setPaleta, salir }: { id: number; paleta: string; setPaleta: (p: string) => void; salir: () => void }) {
  const datos = useDatos(id)
  const [sec, setSec] = useState<Seccion>('inicio')
  const [tab, setTab] = useState(0)
  const [menu, setMenu] = useState(false)
  const [cerrados, setCerrados] = useState<Record<string, boolean>>({})
  const [dialogo, setDialogo] = useState<Dialogo | null>(null)
  const [listo, setListo] = useState(0)
  const [barra, setBarra] = useState(true)
  const [lado, setLado] = useState('')
  const dedo = useRef<{ x: number; y: number } | null>(null)
  const scroll = useRef(0)

  useEffect(() => {
    if (!listo) return
    const t = setTimeout(() => setListo(0), 1600)
    return () => clearTimeout(t)
  }, [listo])

  useEffect(() => {
    const anotar = () => { anotarFijos(id).catch(console.error) }
    anotar()
    document.addEventListener('visibilitychange', anotar)
    return () => document.removeEventListener('visibilitychange', anotar)
  }, [id])

  useEffect(() => { if (datos && !datos.perfil) salir() }, [datos, salir])

  const sinFechas = datos?.deudas.some((d) => !d.inicio)
  useEffect(() => { if (sinFechas) completarDeudas(id).catch(console.error) }, [id, sinFechas])

  // El perfil con el correo del dueño muestra "Aprobar personas"; para ver la lista el servidor pide su contraseña.
  const nombre = datos?.perfil?.nombre
  const esDueno = datos?.perfil?.dueno
  useEffect(() => {
    if (nombre && !esDueno) esCorreoDueno(nombre).then((si) => { if (si) db.perfiles.update(id, { dueno: true }) }).catch(console.error)
  }, [id, nombre, esDueno])

  if (!datos?.perfil) return null
  const ir = (s: Seccion, t = 0) => {
    setLado(ORDEN.indexOf(s) < ORDEN.indexOf(sec) ? 'desde-izq' : s === sec ? '' : 'desde-der')
    setSec(s); setTab(t); setMenu(false); setBarra(true); scroll.current = 0
  }
  // Toda acción pide confirmación y avisa cuando queda hecha.
  const abrir = (d: Dialogo) => setDialogo({ ...d, confirmar: async (v) => { await d.confirmar(v); setListo(Date.now()) } })
  const preguntar = (titulo: string, texto: string, accion: () => unknown) => { setMenu(false); abrir({ titulo, resumen: () => texto, confirmar: accion }) }
  const cerrarSesion = () => preguntar('Cerrar sesión', '¿Quieres salir de tu perfil?', () => { olvidarPase(); salir() })

  const tocar = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement
    // No robar el gesto a la bolita, las pestañas ni las casillas de escribir.
    dedo.current = dialogo || el.closest('input, select, .tabs') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  const soltar = (e: React.TouchEvent) => {
    const i = dedo.current
    dedo.current = null
    if (!i || window.innerWidth > 760) return
    const dx = e.changedTouches[0].clientX - i.x
    const dy = e.changedTouches[0].clientY - i.y
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (menu) { if (dx < 0) setMenu(false); return }
    const n = ORDEN.indexOf(sec)
    if (dx > 0 && (n === 0 || i.x < 50)) setMenu(true)
    else { const otra = ORDEN[n + (dx < 0 ? 1 : -1)]; if (otra) ir(otra) }
  }
  const rodar = (e: React.UIEvent<HTMLElement>) => {
    const { scrollTop: y, scrollHeight, clientHeight } = e.currentTarget
    if (y < 10 || y + clientHeight > scrollHeight - 10) setBarra(true)
    else if (Math.abs(y - scroll.current) > 8) setBarra(y < scroll.current)
    else return
    scroll.current = y
  }
  const actual = SECCIONES[sec]
  // "Aprobar personas" solo existe para el dueño.
  const tabs = actual.tabs.filter((t) => t !== 'Aprobar personas' || datos.perfil!.dueno)
  const Pantalla = actual.pantalla
  const siguiente = PALETAS[(PALETAS.findIndex((p) => p[0] === paleta) + 1) % PALETAS.length][0]

  return (
    <div className="app" onTouchStart={tocar} onTouchEnd={soltar}>
      {menu && <div className="cortina" onClick={() => setMenu(false)} />}
      <nav className={`lado ${menu ? 'abierto' : ''}`}>
        <b className="marca display"><img src="/icon.svg" alt="" width="30" height="30" />AP Wallet</b>
        <div className="quien"><small className="mut">Tu perfil</small><b>{datos.perfil.nombre}</b></div>
        {GRUPOS.map(([nombre, items]) => (
          <div key={nombre} style={{ display: 'contents' }}>
            <button className="grupo" aria-expanded={!cerrados[nombre]} onClick={() => setCerrados({ ...cerrados, [nombre]: !cerrados[nombre] })}>
              <span>{nombre}</span><span className="mut">{cerrados[nombre] ? '+' : '−'}</span>
            </button>
            {!cerrados[nombre] && items.map((s) => (
              <button key={s} className={`nav ${s === sec ? 'sel' : ''}`} onClick={() => ir(s)}><Icono n={s as NombreIcono} />{SECCIONES[s].titulo}</button>
            ))}
          </div>
        ))}
        <span style={{ flex: 1 }} />
        {datos.perfil.dueno && <button className="nav" onClick={() => ir('ajustes', 2)}><Icono n="ajustes" />Aprobar personas</button>}
        <button className="nav" onClick={cerrarSesion}>Cerrar sesión</button>
      </nav>

      <div className="centro">
        <header className="top">
          <button className="sec solo-movil" onClick={() => setMenu(true)} aria-label="Abrir menú"><Icono n="menu" /></button>
          <h1>{actual.titulo}</h1>
          <button className="sec" aria-label="Cambiar color" onClick={() => preguntar('Cambiar color', `¿Cambiar al color ${PALETAS.find((p) => p[0] === siguiente)![1]}?`, () => setPaleta(siguiente))}><span style={{ display: 'block', width: 18, height: 18, borderRadius: '50%', background: 'var(--pri)' }} /></button>
        </header>
        <div className="tabs" role="tablist">
          {tabs.length > 1 && tabs.map((n, i) => (
            <button key={n} role="tab" aria-selected={i === tab} className={`nav ${i === tab ? 'sel' : ''}`} onClick={() => { setLado(i < tab ? 'desde-izq' : 'desde-der'); setTab(i); setBarra(true) }}>{n}</button>
          ))}
        </div>
        <main className={`rejilla ${lado}`} key={sec + tab} onScroll={rodar}>
          <Pantalla datos={datos as Datos} tab={tab} abrir={abrir} ir={ir} />
        </main>
        <nav className={`abajo ${barra ? '' : 'oculta'}`}>
          {(['inicio', 'mov', 'deudas', 'metas'] as const).map((s) => (
            <button key={s} className={`nav ${s === sec ? 'sel' : ''}`} onClick={() => ir(s)}><Icono n={s} />{SECCIONES[s].corto ?? SECCIONES[s].titulo}</button>
          ))}
        </nav>
      </div>
      {dialogo && <Modal d={dialogo} cerrar={() => setDialogo(null)} />}
      {listo > 0 && <div key={listo} className="listo" role="status">✓ Listo</div>}
    </div>
  )
}
