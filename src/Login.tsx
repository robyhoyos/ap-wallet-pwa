import { type FormEvent, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { crearPerfil, db, entrar } from './db'

export const PALETAS = [['noche', 'Noche violeta', '#8B7CFF'], ['nube', 'Nube índigo', '#4F46E5'], ['lima', 'Grafito lima', '#C6F24E']] as const

export default function Login({ paleta, setPaleta, dentro }: { paleta: string; setPaleta: (p: string) => void; dentro: (id: number) => void }) {
  const hayPerfiles = useLiveQuery(() => db.perfiles.count())
  const [modo, setModo] = useState<'entrar' | 'crear'>()
  const [nombre, setNombre] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [ayuda, setAyuda] = useState(false)
  const actual = modo ?? (hayPerfiles === 0 ? 'crear' : 'entrar')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return setError('Escribe tu nombre.')
    if (pin.length !== 4) return setError('El PIN debe tener 4 números.')
    try {
      dentro(actual === 'crear' ? await crearPerfil(nombre.trim(), pin, paleta) : await entrar(nombre.trim(), pin))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar.')
    }
  }

  return (
    <main className="login">
      <div className="login-hero">
        <b className="display">AP Wallet</b>
        <h1>Tu plata, clara y bajo control.</h1>
        <span>Funciona sin internet. Tus datos se quedan en tu dispositivo.</span>
        <div className="login-ej">
          <div className="entre"><span>Meta vivienda</span><b>16%</b></div>
          <div className="bar" style={{ background: 'rgba(0,0,0,.22)' }}><div style={{ width: '16%', background: 'currentColor' }} /></div>
          <small>Ejemplo de cómo verás tu avance</small>
        </div>
      </div>
      <div className="login-form">
        <form onSubmit={enviar} noValidate>
          <div className="segmento">
            {(['entrar', 'crear'] as const).map((m) => (
              <button key={m} type="button" className={`nav ${actual === m ? 'sel' : ''}`} onClick={() => { setModo(m); setError('') }}>
                {m === 'entrar' ? 'Entrar' : 'Crear perfil'}
              </button>
            ))}
          </div>
          <label>Nombre<input value={nombre} maxLength={30} autoComplete="username" placeholder="Ej: Ana" onChange={(e) => setNombre(e.target.value)} /></label>
          <label>PIN de 4 números<input type="password" inputMode="numeric" maxLength={4} value={pin} autoComplete="off" placeholder="••••" onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></label>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="pri" type="submit" style={{ height: 50 }}>{actual === 'crear' ? 'Crear mi perfil' : 'Entrar'}</button>
          <div style={{ textAlign: 'center' }}>
            <span className="mut">Color </span>
            {PALETAS.map(([id, n, color]) => (
              <button key={id} type="button" className={`sw ${paleta === id ? 'sel' : ''}`} aria-label={n} aria-pressed={paleta === id} onClick={() => setPaleta(id)}><i style={{ background: color }} /></button>
            ))}
          </div>
          <button type="button" className="mut" aria-expanded={ayuda} onClick={() => setAyuda(!ayuda)}>¿Por qué un PIN? {ayuda ? '−' : '+'}</button>
          {ayuda && <div className="nota">Separa los perfiles en este dispositivo, sin correo ni internet. No cifra los datos; si lo olvidas no se puede recuperar.</div>}
        </form>
      </div>
    </main>
  )
}
