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

let temporal = ''
function dispositivo() {
  return guardado('dispositivo') ?? (temporal ||= guardado('dispositivo', crypto.randomUUID()) ?? crypto.randomUUID())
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

/** Envía la solicitud (una sola vez por celular) y devuelve cómo va. */
export async function pedirAcceso(nombre: string): Promise<Estado> {
  const estado: Estado = await enviar('/rest/v1/rpc/apwallet_solicitar', { p_dispositivo: dispositivo(), p_nombre: nombre })
  guardado('acceso', estado)
  return estado
}

export async function entrarAdmin(email: string, password: string): Promise<string> {
  try {
    const token: string = (await enviar('/auth/v1/token?grant_type=password', { email, password })).access_token
    await enviar('/rest/v1/rpc/apwallet_aprobarme', { p_dispositivo: dispositivo(), p_nombre: 'Administrador' }, token)
    guardado('acceso', 'aprobado')
    return token
  } catch (e) {
    const m = e instanceof Error ? e.message : ''
    if (e instanceof TypeError) throw new Error('No hay internet. Conéctate e inténtalo otra vez.')
    if (/invalid login/i.test(m)) throw new Error('El correo o la contraseña no coinciden con los de Ransound.')
    throw new Error(m || 'No se pudo entrar.')
  }
}
export const listar = (token: string): Promise<Solicitud[]> => enviar('/rest/v1/rpc/apwallet_lista', {}, token)
export const decidir = (token: string, id: number, estado: Estado) => enviar('/rest/v1/rpc/apwallet_decidir', { p_id: id, p_estado: estado }, token)
