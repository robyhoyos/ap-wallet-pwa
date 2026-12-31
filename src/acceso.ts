import { crearPerfil, db, type Perfil } from './db'

// Aprobación de personas. La clave publicable es pública por diseño: la base solo deja
// pedir acceso, y ver o aprobar solicitudes exige la cuenta del administrador.
const URL_BASE = 'https://almhzlnaomexrkgftuih.supabase.co'
const CLAVE = 'sb_publishable_6M-_1fnn_MJf4WtUmPcbxQ_F9G2U-kI'

export type Estado = 'pendiente' | 'aprobado' | 'rechazado'
export interface Solicitud { id: number; nombre: string; estado: Estado; creada: string }

export function guardado(clave: string, valor?: string) {
  try {
    if (valor !== undefined) localStorage.setItem(clave, valor)
    return localStorage.getItem(clave)
  } catch { return null }
}

/** La aprobación es de cada persona. El primer perfil del celular conserva la llave que ya tenía. */
export async function ficha(id: number): Promise<Perfil & { llave: string }> {
  return db.transaction('rw', db.perfiles, async () => {
    const p = (await db.perfiles.get(id))!
    if (!p.llave) {
      const primero = (await db.perfiles.orderBy('id').first())?.id === id
      p.llave = (primero && guardado('dispositivo')) || crypto.randomUUID()
      if (primero && guardado('dispositivo') && guardado('acceso') === 'aprobado') p.acceso = 'aprobado'
      await db.perfiles.put(p)
    }
    return p as Perfil & { llave: string }
  })
}

async function enviar(ruta: string, cuerpo: object, token?: string) {
  const r = await fetch(URL_BASE + ruta, {
    method: 'POST',
    headers: { apikey: CLAVE, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(cuerpo)
  })
  const texto = await r.text()
  const datos = texto ? JSON.parse(texto) : null
  if (!r.ok) throw new Error(datos?.message ?? datos?.msg ?? datos?.error_description ?? 'No se pudo conectar.')
  return datos
}

/** Envía la solicitud (una sola vez por persona) y devuelve cómo va. */
export async function pedirAcceso(id: number): Promise<Estado> {
  const p = await ficha(id)
  const estado: Estado = await enviar('/rest/v1/rpc/apwallet_solicitar', { p_dispositivo: p.llave, p_nombre: p.nombre.slice(0, 30) })
  await db.perfiles.update(id, { acceso: estado })
  return estado
}

// Huella del correo del dueño: solo ese correo se consulta en internet, y el correo no queda en el código.
const HUELLA_DUENO = 'd0b0be0fec6e4e7fd50115be5f27cbba8d69ec7904f1686cf8c1788334348ff8'
export async function esCorreoDueno(correo: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(correo.toLowerCase()))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('') === HUELLA_DUENO
}

// Solo en memoria: al cerrar la app se olvida.
let tokenDueno = ''
export const pase = () => tokenDueno
export const olvidarPase = () => { tokenDueno = '' }

/** Comprueba la cuenta del dueño en el servidor. */
export async function entrarAdmin(email: string, password: string): Promise<string> {
  try {
    const token: string = (await enviar('/auth/v1/token?grant_type=password', { email, password })).access_token
    await enviar('/rest/v1/rpc/apwallet_lista', {}, token)
    return (tokenDueno = token)
  } catch (e) {
    const m = e instanceof Error ? e.message : ''
    if (e instanceof TypeError) throw new Error('No hay internet. Conéctate e inténtalo otra vez.')
    if (/invalid login/i.test(m)) throw new Error('El correo o la contraseña no coinciden con los de Ransound.')
    throw new Error(m || 'No se pudo entrar.')
  }
}

/** Si el nombre es el correo del dueño y el servidor lo confirma, abre su perfil como dueño. Si no, devuelve null. */
export async function entrarDueno(correo: string, clave: string, paleta: string): Promise<number | null> {
  if (!(await esCorreoDueno(correo))) return null
  let token: string
  try { token = await entrarAdmin(correo, clave) } catch { return null }
  const id = (await db.perfiles.where('nombre').equalsIgnoreCase(correo).first())?.id ?? (await crearPerfil(correo, clave, paleta))
  const p = await ficha(id)
  await enviar('/rest/v1/rpc/apwallet_aprobarme', { p_dispositivo: p.llave, p_nombre: p.nombre }, token)
  await db.perfiles.update(id, { dueno: true, acceso: 'aprobado' })
  return id
}
export const listar = (token: string): Promise<Solicitud[]> => enviar('/rest/v1/rpc/apwallet_lista', {}, token)
export const decidir = (token: string, id: number, estado: Estado) => enviar('/rest/v1/rpc/apwallet_decidir', { p_id: id, p_estado: estado }, token)
