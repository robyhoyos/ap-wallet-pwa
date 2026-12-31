import { type FormEvent, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { crearPerfil, db, entrar } from './db'
import { Admin } from './Acceso'

export const PALETAS = [['noche', 'Noche violeta', '#8B7CFF'], ['nube', 'Nube índigo', '#4F46E5'], ['lima', 'Grafito lima', '#C6F24E']] as const

const Persona = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z" /></svg>
const Candado = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 8h-1V6a5 5 0 00-10 0v2H6a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V10a2 2 0 00-2-2zm-6 9a2 2 0 110-4 2 2 0 010 4zm3.1-9H8.9V6a3.1 3.1 0 016.2 0v2z" /></svg>

export default function Login({ paleta, dentro }: { paleta: string; dentro: (id: number) => void }) {
  const hayPerfiles = useLiveQuery(() => db.perfiles.count())
  const [modo, setModo] = useState<'entrar' | 'crear'>()
  const [nombre, setNombre] = useState('')
  const [clave, setClave] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState('')
  const [admin, setAdmin] = useState(false)
  const actual = modo ?? (hayPerfiles === 0 ? 'crear' : 'entrar')
  const crear = actual === 'crear'

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return setError('Escribe el nombre del perfil.')
    if (clave.length < 4) return setError('La clave debe tener mínimo 4 caracteres.')
    try {
      dentro(crear ? await crearPerfil(nombre.trim(), clave, paleta) : await entrar(nombre.trim(), clave))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar.')
    }
  }

  if (admin) {
    return (
      <main className="espera">
        <div className="card">
          <img src="/icon.svg" alt="" width="64" height="64" />
          <Admin />
          <button className="sec" onClick={() => setAdmin(false)}>Volver al inicio</button>
        </div>
      </main>
    )
  }

  return (
    <main className="login">
      <div className="login-marca">
        <img src="/icon.svg" alt="" width="76" height="76" />
        <h1>AP Wallet</h1>
        <span>Tu patrimonio bajo control</span>
      </div>
      <form className="login-hoja" onSubmit={enviar} noValidate>
        <h2>{crear ? 'Crear perfil familiar' : 'Acceder a mi hogar'}</h2>
        <div className="login-modo">
          {(['entrar', 'crear'] as const).map((m) => (
            <button key={m} type="button" className={actual === m ? 'activo' : ''} aria-pressed={actual === m} onClick={() => { setModo(m); setError('') }}>
              {m === 'entrar' ? 'Iniciar sesión' : 'Crear perfil'}
            </button>
          ))}
        </div>
        <div className="login-campo">
          <Persona />
          <input aria-label="Nombre del perfil" placeholder="Nombre del perfil" value={nombre} maxLength={30} autoComplete="username" onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="login-campo">
          <Candado />
          <input aria-label="Clave" type={ver ? 'text' : 'password'} placeholder={crear ? 'Crea una clave (mín. 4)' : 'Clave'} value={clave} maxLength={40} autoComplete={crear ? 'new-password' : 'current-password'} onChange={(e) => setClave(e.target.value)} />
          <button type="button" className="login-ver" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Ver'}</button>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="login-entrar" type="submit">{crear ? 'Registrar y entrar' : 'Iniciar sesión'}</button>
        {crear && <small className="mut">Cada perfil guarda sus finanzas por separado en este dispositivo. Si olvidas la clave no se puede recuperar.</small>}
        <button type="button" className="mut" onClick={() => setAdmin(true)}>Soy el dueño de la app</button>
      </form>
    </main>
  )
}
