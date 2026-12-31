import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { abonarMeta, db, type Meta } from '../db'
import { duracion, mesDe, mesesParaMeta, nombreMes, pesos, porcentaje, sumarMeses } from '../calc'
import { Acciones, Barra, Card, Icono } from '../ui'

const TIPOS: [Meta['tipo'], string, string][] = [
  ['vivienda', 'Casa', 'tu casa'], ['carro', 'Carro', 'tu carro'], ['moto', 'Moto', 'tu moto'], ['lote', 'Lote', 'tu lote'],
  ['estudio', 'Estudio', 'tu estudio'], ['viaje', 'Viaje', 'tu viaje'], ['emergencia', 'Imprevistos', 'tu colchón para imprevistos'], ['otra', 'Otra', 'tu meta']
]

export default function Metas({ datos, abrir }: PropsPantalla) {
  const { metas, hoy } = datos
  const perfil = datos.perfil.id!
  const [tipo, setTipo] = useState<Meta['tipo']>('vivienda')
  const [form, setForm] = useState({ nombre: '', objetivo: '', ahorrado: '', aporte: '' })
  const [aviso, setAviso] = useState('')
  const [guia, setGuia] = useState<boolean | null>(null)
  const verGuia = guia ?? !metas.length
  const [, etiqueta, tu] = TIPOS.find((t) => t[0] === tipo)!
  const objetivo = Number(form.objetivo)
  const aporte = Number(form.aporte)
  const falta = mesesParaMeta(objetivo, Number(form.ahorrado), aporte)
  const escribir = (campo: keyof typeof form, soloNumeros = true) => (e: { target: { value: string } }) =>
    setForm({ ...form, [campo]: soloNumeros ? e.target.value.replace(/\D/g, '') : e.target.value })
  const enPesos = (v: string) => v && <small className="mut">{pesos(Number(v))}</small>
  const cuando = (meses: number) => `${duracion(meses)} (${nombreMes(sumarMeses(mesDe(hoy), meses)).toLowerCase()})`

  function guardar() {
    if (!objetivo) return setAviso('Escribe cuánto cuesta.')
    setAviso('')
    const nombre = form.nombre.trim() || (tipo === 'vivienda' ? 'Casa (cuota inicial)' : tipo === 'otra' ? 'Mi meta' : etiqueta)
    abrir({
      titulo: 'Nueva meta',
      resumen: () => `¿Guardar ${nombre}: cuesta ${pesos(objetivo)}?`,
      confirmar: async () => {
        await db.metas.add({ perfil, tipo, nombre, objetivo, ahorrado: Number(form.ahorrado), aporte })
        setForm({ nombre: '', objetivo: '', ahorrado: '', aporte: '' })
        setAviso('Meta guardada ✓')
      }
    })
  }

  const editar = (m: Meta) => abrir({
    titulo: 'Editar meta',
    campos: [
      { id: 'nombre', nombre: 'Nombre', valor: m.nombre },
      { id: 'objetivo', nombre: '¿Cuánto cuesta?', tipo: 'monto', valor: m.objetivo },
      { id: 'ahorrado', nombre: '¿Cuánto llevas guardado?', tipo: 'monto', valor: m.ahorrado },
      { id: 'aporte', nombre: '¿Cuánto puedes guardar al mes?', tipo: 'monto', valor: m.aporte, opcional: true }
    ],
    resumen: (v) => `¿Guardar ${v.nombre}: cuesta ${pesos(Number(v.objetivo))}?`,
    confirmar: (v) => db.metas.update(m.id!, { nombre: v.nombre.trim(), objetivo: Number(v.objetivo), ahorrado: Number(v.ahorrado), aporte: Number(v.aporte) })
  })

  const abonar = (m: Meta) => abrir({
    titulo: `Guardar plata para ${m.nombre}`,
    campos: [
      { id: 'monto', nombre: '¿Cuánto vas a guardar?', tipo: 'monto', valor: m.aporte || '' },
      { id: 'fecha', nombre: 'Fecha', tipo: 'fecha', valor: hoy }
    ],
    resumen: (v) => `¿Guardar ${pesos(Number(v.monto))}? Se anotará como ahorro del mes.`,
    confirmar: (v) => abonarMeta(m, Number(v.monto), v.fecha)
  })

  return (
    <>
      <Card titulo="¿Para qué quieres ahorrar?">
        <button type="button" className="ayuda" aria-expanded={verGuia} onClick={() => setGuia(!verGuia)}>¿Cómo funciona? {verGuia ? '−' : '+'}</button>
        {verGuia && (
          <div className="nota">
            Aquí anotas algo que quieres comprar o lograr, y ves cuánto te falta. Es como una alcancía con un dibujo que se va llenando.
            <ol className="guia">
              <li><b>Toca</b> lo que quieres: casa, moto, viaje…</li>
              <li>Escribe <b>cuánto cuesta</b>. Si ya tienes algo, ponlo también.</li>
              <li>Si puedes, di cuánto guardarías al mes. <b>No es obligatorio.</b></li>
              <li>Toca <b>Guardar</b> y confirma. Tu meta aparece abajo, en "Tus metas".</li>
              <li>Cada vez que apartes plata, así sea poquita, toca <b>+ Guardar plata</b>. La barra se llena.</li>
            </ol>
            Ejemplo: un viaje de $1.200.000 guardando $100.000 al mes se logra en 12 meses.<br />
            <b>Ojo:</b> la app no guarda tu dinero, solo lo anota. La plata la guardas tú.
          </div>
        )}
        <span className="mut">Toca una opción. Puedes tener varias.</span>
        <div className="metas-op">
          {TIPOS.map(([id, nombre]) => (
            <button key={id} className={tipo === id ? 'sel' : ''} aria-pressed={tipo === id} onClick={() => { setTipo(id); setAviso('') }}>
              <Icono n={id === 'vivienda' ? 'casa' : id} t={28} />{nombre}
            </button>
          ))}
        </div>
        {tipo === 'vivienda' && <div className="nota">Para una casa casi nunca pagas todo: ahorras la <b>cuota inicial</b> (una parte, casi siempre entre 20 y 30 de cada 100 pesos) y el resto lo presta el banco. Pregunta también por subsidios en tu caja de compensación.</div>}
        {tipo === 'emergencia' && <div className="nota">Es plata para sorpresas: una enfermedad o quedarte sin trabajo. Lo ideal es juntar 3 meses de gastos obligatorios.</div>}
        {tipo === 'otra' && <label>¿Cómo se llama?<input value={form.nombre} placeholder="Ej: Computador" onChange={escribir('nombre', false)} /></label>}
        <label>{tipo === 'vivienda' ? '¿Cuánto es la cuota inicial?' : '¿Cuánto cuesta?'}<input value={form.objetivo} inputMode="numeric" onChange={escribir('objetivo')} />{enPesos(form.objetivo)}</label>
        <label>¿Ya tienes algo guardado?<input value={form.ahorrado} inputMode="numeric" placeholder="0" onChange={escribir('ahorrado')} />{enPesos(form.ahorrado)}</label>
        <label>¿Cuánto puedes guardar al mes? (si quieres)<input value={form.aporte} inputMode="numeric" onChange={escribir('aporte')} />{enPesos(form.aporte)}</label>
        {objetivo > 0 && aporte > 0 && falta > 0 && <div className="nota">Si guardas <b>{pesos(aporte)}</b> cada mes, tendrás {tu} en <b>{cuando(falta)}</b>.</div>}
        {aviso && <span role="status">{aviso}</span>}
        <button className="pri" onClick={guardar}>Guardar</button>
      </Card>
      <Card titulo="Tus metas">
        {metas.map((m) => {
          const pct = porcentaje(m.ahorrado, m.objetivo)
          const meses = mesesParaMeta(m.objetivo, m.ahorrado, m.aporte ?? 0)
          return (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
              <Barra nombre={m.nombre} valor={`${pct}%`} pct={pct} color={m.tipo === 'emergencia' ? undefined : 'var(--a2)'} />
              <span className="mut">
                Llevas {pesos(m.ahorrado)} de {pesos(m.objetivo)}.{' '}
                {meses === 0 ? '¡Lo lograste! 🎉' : Number.isFinite(meses) ? `Guardando ${pesos(m.aporte!)} al mes, te faltan ${cuando(meses)}.` : 'Edítala y pon cuánto puedes guardar al mes.'}
              </span>
              <div className="entre">
                <button className="sec" onClick={() => abonar(m)}>+ Guardar plata</button>
                <span><Acciones nombre={m.nombre} editar={() => editar(m)} borrar={() => abrir({ titulo: 'Eliminar', resumen: () => `¿Eliminar la meta "${m.nombre}"? Lo ya anotado como ahorro se queda.`, confirmar: () => db.metas.delete(m.id!) })} /></span>
              </div>
            </div>
          )
        })}
        {!metas.length && <span className="mut">Aún no tienes metas. Elige una y llena los datos.</span>}
      </Card>
    </>
  )
}
