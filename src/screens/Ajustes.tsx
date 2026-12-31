import { useRef, useState } from 'react'
import type { PropsPantalla } from '../App'
import { db, exportar, importar } from '../db'
import { Card, Fila } from '../ui'
import { Admin } from '../Acceso'

export default function Ajustes({ datos, tab, abrir }: PropsPantalla) {
  const perfil = datos.perfil.id!
  const archivo = useRef<HTMLInputElement>(null)
  const [aviso, setAviso] = useState('')

  async function descargar() {
    const url = URL.createObjectURL(new Blob([await exportar(perfil)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `ap-wallet-${datos.perfil.nombre}-${datos.hoy}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setAviso('Copia descargada ✓')
  }

  async function restaurar(f?: File) {
    if (!f) return
    const texto = await f.text()
    abrir({
      titulo: 'Restaurar copia',
      resumen: () => `¿Reemplazar los datos de este perfil con "${f.name}"?`,
      confirmar: async () => { await importar(perfil, texto); setAviso('Copia restaurada ✓') }
    })
  }

  const vaciar = () => abrir({
    titulo: 'Borrar datos',
    resumen: () => '¿Borrar TODOS los movimientos, deudas, metas y citas de este perfil? No se puede deshacer. Exporta una copia antes.',
    confirmar: () => db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) if (t.name !== 'perfiles') await t.where({ perfil }).delete()
    })
  })

  const cambiarNombre = () => abrir({
    titulo: 'Cambiar mi nombre',
    campos: [{ id: 'nombre', nombre: 'Nombre nuevo', valor: datos.perfil.nombre }],
    resumen: (v) => `¿Cambiar tu nombre a "${v.nombre.trim()}"? Con ese nombre iniciarás sesión.`,
    confirmar: async (v) => {
      const nombre = v.nombre.trim().slice(0, 30)
      const otro = await db.perfiles.where('nombre').equalsIgnoreCase(nombre).first()
      if (otro && otro.id !== perfil) throw new Error('Ya hay un perfil con ese nombre.')
      await db.perfiles.update(perfil, { nombre })
    }
  })

  if (tab === 2 && datos.perfil.dueno) return <Card titulo="Quién puede entrar" clase="ancho"><Admin correo={datos.perfil.nombre} /></Card>

  if (tab === 1) {
    return (
      <Card titulo={datos.perfil.nombre} clase="ancho">
        <Fila titulo="Nombre" detalle="Con este nombre inicias sesión" valor={datos.perfil.nombre} />
        <button className="pri" onClick={cambiarNombre}>Cambiar mi nombre</button>
        <Fila titulo="Clave" valor="••••" />
        <Fila titulo="Moneda" detalle="Peso colombiano" valor="COP" />
        <button className="sec" onClick={vaciar}>Borrar los datos de este perfil</button>
      </Card>
    )
  }

  return (
    <Card titulo="Tus datos" clase="ancho" ayuda="Tus cuentas viven en este navegador. Si borras los datos del navegador o cambias de celular se pierden: guarda una copia cada mes. El archivo no está cifrado.">
      <span>Viven solo en este dispositivo.</span>
      <button className="pri" onClick={() => abrir({ titulo: 'Exportar copia', resumen: () => '¿Descargar una copia de tus datos?', confirmar: descargar })}>Exportar copia</button>
      <button className="sec" onClick={() => archivo.current?.click()}>Restaurar desde archivo</button>
      <input ref={archivo} type="file" accept="application/json" hidden onChange={(e) => { restaurar(e.target.files?.[0]); e.target.value = '' }} />
      {aviso && <span role="status">{aviso}</span>}
    </Card>
  )
}
