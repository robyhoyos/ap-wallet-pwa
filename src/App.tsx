import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { anotarFijos, db } from './db'
import { isoLocal } from './calc'
import { Icono, Modal, type Dialogo, type NombreIcono } from './ui'
import Login, { PALETAS } from './Login'
import { Puerta } from './Acceso'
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
  const [usuario, setUsuario] = useState(false)
  const [cerrados, setCerrados] = useState<Record<string, boolean>>({})
  const [dialogo, setDialogo] = useState<Dialogo | null>(null)

  useEffect(() => {
    const anotar = () => { anotarFijos(id).catch(console.error) }
    anotar()
    document.addEventListener('visibilitychange', anotar)
    return () => document.removeEventListener('visibilitychange', anotar)
  }, [id])

  useEffect(() => { if (datos && !datos.perfil) salir() }, [datos, salir])

  if (!datos?.perfil) return null
  const ir = (s: Seccion, t = 0) => { setSec(s); setTab(t); setMenu(false); setUsuario(false) }
  const actual = SECCIONES[sec]
  const Pantalla = actual.pantalla
  const siguiente = PALETAS[(PALETAS.findIndex((p) => p[0] === paleta) + 1) % PALETAS.length][0]

  return (
    <div className="app">
      {menu && <div className="cortina" onClick={() => setMenu(false)} />}
      <nav className={`lado ${menu ? 'abierto' : ''}`}>
        <b className="marca display"><img src="/icon.svg" alt="" width="30" height="30" />AP Wallet</b>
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
        <button className="nav" onClick={salir}>Cerrar sesión</button>
      </nav>

      <div className="centro">
        <header className="top">
          <button className="sec solo-movil" onClick={() => setMenu(true)} aria-label="Abrir menú"><Icono n="menu" /></button>
          <h1>{actual.titulo}</h1>
          <button className="sec" aria-label="Cambiar color" onClick={() => setPaleta(siguiente)}><span style={{ display: 'block', width: 18, height: 18, borderRadius: '50%', background: 'var(--pri)' }} /></button>
          <button className="sec" aria-expanded={usuario} onClick={() => setUsuario(!usuario)}>{datos.perfil.nombre} ▾</button>
          {usuario && (
            <div className="card menu-user">
              <button className="nav" onClick={() => ir('ajustes')}>Copia de seguridad</button>
              <button className="nav" onClick={salir}>Cambiar de perfil</button>
            </div>
          )}
        </header>
        <div className="tabs" role="tablist">
          {actual.tabs.length > 1 && actual.tabs.map((n, i) => (
            <button key={n} role="tab" aria-selected={i === tab} className={`nav ${i === tab ? 'sel' : ''}`} onClick={() => setTab(i)}>{n}</button>
          ))}
        </div>
        <main className="rejilla" key={sec + tab}>
          <Pantalla datos={datos as Datos} tab={tab} abrir={setDialogo} ir={ir} />
        </main>
        <nav className="abajo">
          {(['inicio', 'mov', 'deudas', 'metas'] as const).map((s) => (
            <button key={s} className={`nav ${s === sec ? 'sel' : ''}`} onClick={() => ir(s)}><Icono n={s} />{SECCIONES[s].corto ?? SECCIONES[s].titulo}</button>
          ))}
        </nav>
      </div>
      {dialogo && <Modal d={dialogo} cerrar={() => setDialogo(null)} />}
    </div>
  )
}
