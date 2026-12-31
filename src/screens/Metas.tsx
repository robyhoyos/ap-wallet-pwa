import { useState } from 'react'
import type { PropsPantalla } from '../App'
import { db, type Meta } from '../db'
import { avancePlan, pesos, porcentaje } from '../calc'
import MetaDetalle, { DIBUJO } from './MetaDetalle'
import { Barra, Card, Icono } from '../ui'

const TIPOS: [Meta['tipo'], string, string][] = [
  ['vivienda', 'Casa', 'tu casa'], ['carro', 'Carro', 'tu carro'], ['moto', 'Moto', 'tu moto'], ['lote', 'Lote', 'tu lote'],
  ['estudio', 'Estudio', 'tu estudio'], ['viaje', 'Viaje', 'tu viaje'], ['emergencia', 'Imprevistos', 'tu colchón para imprevistos'], ['otra', 'Otra', 'tu meta']
]

export default function Metas({ datos, abrir }: PropsPantalla) {
  const { metas } = datos
  const perfil = datos.perfil.id!
  const [tipo, setTipo] = useState<Meta['tipo']>('vivienda')
  const [form, setForm] = useState({ nombre: '', objetivo: '', ahorrado: '' })
  const [abierta, setAbierta] = useState<number | null>(null)
  const [aviso, setAviso] = useState('')
  const [guia, setGuia] = useState<boolean | null>(null)
  const verGuia = guia ?? !metas.length
  const [, etiqueta, tu] = TIPOS.find((t) => t[0] === tipo)!
  const objetivo = Number(form.objetivo)
  const escribir = (campo: keyof typeof form, soloNumeros = true) => (e: { target: { value: string } }) =>
    setForm({ ...form, [campo]: soloNumeros ? e.target.value.replace(/\D/g, '') : e.target.value })
  const enPesos = (v: string) => v && <small className="mut">{pesos(Number(v))}</small>

  function guardar() {
    if (!objetivo) return setAviso('Escribe cuánto cuesta.')
    setAviso('')
    const nombre = form.nombre.trim() || (tipo === 'vivienda' ? 'Casa (cuota inicial)' : tipo === 'otra' ? 'Mi meta' : etiqueta)
    abrir({
      titulo: 'Nueva meta',
      resumen: () => `¿Guardar ${nombre}: cuesta ${pesos(objetivo)}?`,
      confirmar: async () => {
        const id = await db.metas.add({ perfil, tipo, nombre, objetivo, ahorrado: Number(form.ahorrado) })
        setForm({ nombre: '', objetivo: '', ahorrado: '' })
        setAbierta(id)
      }
    })
  }

  const elegida = metas.find((m) => m.id === abierta)
  if (elegida) return <MetaDetalle key={elegida.id} m={elegida} datos={datos} abrir={abrir} volver={() => setAbierta(null)} />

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
              <li>Toca <b>Guardar</b> y confirma.</li>
              <li>Arma tu plan: cada cuánto guardas y <b>en cuántas cuotas</b>.</li>
              <li>Cada vez que apartes plata, toca <b>+ Guardé una cuota</b>. Se marca un cuadrito.</li>
            </ol>
            Ejemplo: un viaje de $1.200.000 en 12 cuotas son $100.000 cada una.<br />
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
        {aviso && <span role="status">{aviso}</span>}
        <button className="pri" onClick={guardar}>Guardar</button>
      </Card>
      {metas.length > 0 && (
        <Card titulo="Tus metas" clase="primero">
          <span className="mut">Toca una para ver tus cuotas.</span>
          {metas.map((m) => {
            const pct = porcentaje(m.ahorrado, m.objetivo)
            const a = m.plan && avancePlan(m.plan, m.objetivo, m.ahorrado)
            return (
              <button key={m.id} className="meta-fila" onClick={() => setAbierta(m.id!)}>
                <Barra nombre={`${DIBUJO[m.tipo]} ${m.nombre}`} valor={`${pct}% ›`} pct={pct} color="var(--a2)" />
                <span className="mut">{a ? `${a.hechas} de ${a.total} cuotas` : 'Toca para armar tu plan'} · {pesos(m.ahorrado)} de {pesos(m.objetivo)}</span>
              </button>
            )
          })}
        </Card>
      )}
    </>
  )
}
