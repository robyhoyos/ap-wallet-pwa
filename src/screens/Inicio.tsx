import type { PropsPantalla } from '../App'
import { cargarEjemplo } from '../db'
import { avisoDeuda, cuotasDeuda, fechaDelMes, mesDe, nivelEndeudamiento, nombreMes, pesos, porcentaje, resumenMes, sumarMeses, type DeudaPlan } from '../calc'
import { Barra, Card, Fila } from '../ui'
import { dialogoPago } from './Deudas'

export default function Inicio({ datos, tab, abrir, ir }: PropsPantalla) {
  const { movimientos, fijos, deudas, metas, hoy } = datos
  const mes = mesDe(hoy)
  const r = resumenMes(movimientos, mes)

  const proximos = [
    ...fijos.filter((f) => f.tipo === 'gasto').map((f) => ({ nombre: f.desc, dia: f.dia, monto: f.monto, ya: f.ultimo === mes })),
  ]
    .filter((p) => !p.ya)
    .map((p) => ({ nombre: p.nombre, monto: p.monto, fecha: fechaDelMes(mes, p.dia), deuda: false }))
    .concat(deudas.filter((d) => d.saldo > 0 && d.inicio).flatMap((d) => cuotasDeuda(d as DeudaPlan).filter((c) => !c.pagada).slice(0, 1).map((c) => ({ nombre: d.nombre, monto: c.falta, fecha: c.fecha, deuda: true }))))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const dias = (f: string) => Math.round((Date.parse(f) - Date.parse(hoy)) / 86_400_000)
  const cuando = (f: string) => { const n = dias(f); return n < 0 ? `Sin registrar · venció el ${Number(f.slice(8))}` : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días` }

  const avisos = deudas.filter((d) => d.inicio).flatMap((d) => {
    const a = avisoDeuda(d as DeudaPlan, hoy)
    return a ? [{ d, ...a }] : []
  }).sort((a, b) => Number(b.atrasada) - Number(a.atrasada))
  const banners = avisos.map((a) => (
    <div key={a.d.id} className={`aviso ancho ${a.atrasada ? 'mal' : ''}`} role="alert">
      <span>{a.atrasada ? '🚨' : '🔔'} <b>{a.texto}</b><br />{a.d.nombre}: {pesos(a.monto)}</span>
      <button className="sec" onClick={() => abrir(dialogoPago(a.d, a.monto, hoy))}>Pagar</button>
    </div>
  ))

  if (tab === 1) {
    const emergencia = metas.find((m) => m.tipo === 'emergencia')
    const alertas = [
      ...proximos.filter((p) => !p.deuda && dias(p.fecha) <= 5).map((p) => ({ t: p.nombre, s: cuando(p.fecha), v: pesos(p.monto) })),
      ...(r.ingresos && r.disponible < 0 ? [{ t: 'Gastaste más de lo que ingresó', s: nombreMes(mes), v: pesos(r.disponible) }] : []),
      ...(emergencia && porcentaje(emergencia.ahorrado, emergencia.objetivo) < 50 ? [{ t: 'Ahorro para imprevistos bajo', s: 'Menos de la mitad de la meta', v: `${porcentaje(emergencia.ahorrado, emergencia.objetivo)}%` }] : [])
    ]
    return (
      <>
        {banners}
        <Card titulo="Para revisar" clase="ancho">
          {alertas.length ? alertas.map((a, i) => <Fila key={i} titulo={a.t} detalle={a.s} valor={a.v} />) : <span className="mut">{avisos.length ? 'No hay más alertas.' : 'Todo al día. No hay alertas.'}</span>}
        </Card>
      </>
    )
  }

  const base = r.ingresos || r.gastado
  const partes = [
    { n: '🏠 Obligatorio', v: r.fijo, c: 'var(--pri)', tope: 50, texto: 'Lo ideal: máximo 50 de cada 100 pesos.', bien: porcentaje(r.fijo, base) <= 50, mal: 'Te estás pasando.' },
    { n: '🍦 Gustos', v: r.variable, c: 'var(--a3)', tope: 30, texto: 'Lo ideal: máximo 30.', bien: porcentaje(r.variable, base) <= 30, mal: 'Te estás pasando.' },
    { n: '🐷 Ahorro', v: r.ahorro, c: 'var(--a2)', tope: 20, texto: 'Lo ideal: mínimo 20.', bien: porcentaje(r.ahorro, base) >= 20, mal: r.ahorro ? 'Intenta guardar un poco más.' : 'Aún no has guardado.' }
  ]
  const n = nivelEndeudamiento(deudas.filter((d) => d.saldo > 0).reduce((s, d) => s + d.cuota, 0), r.ingresos)
  const meses = [5, 4, 3, 2, 1, 0].map((i) => sumarMeses(mes, -i)).map((m) => ({ m, g: resumenMes(movimientos, m).gastado }))
  const max = Math.max(1, ...meses.map((x) => x.g))
  const vacio = !movimientos.length && !deudas.length && !metas.length && !fijos.length

  return (
    <>
      {banners}
      <Card titulo={`${r.ingresos ? 'Te queda para' : 'Has gastado en'} ${nombreMes(mes).toLowerCase()}`} clase="hero ancho">
        <div className="display grande">{pesos(r.ingresos ? r.disponible : r.gastado)}</div>
        <span>{r.ingresos ? <>Entró {pesos(r.ingresos)} · Salió {pesos(r.gastado)}</> : 'Si anotas lo que te entra, te digo cuánto te queda.'}</span>
        <button className="sec" onClick={() => ir('mov', 2)}>+ Anotar plata que me entró</button>
      </Card>
      {vacio && (
        <Card titulo="Empieza aquí" clase="ancho">
          <span><b>No necesitas tener sueldo.</b> Si vives al día, anota lo que te entra cada vez que ganes algo. También puedes anotar solo tus gastos.</span>
          <div className="entre">
            <button className="pri" onClick={() => ir('mov', 0)}>Anotar un gasto</button>
            <button className="sec" onClick={() => abrir({ titulo: 'Datos de ejemplo', resumen: () => '¿Llenar este perfil con datos ficticios? Luego puedes borrarlos desde Ajustes.', confirmar: () => cargarEjemplo(datos.perfil.id!) })}>Ver con datos de ejemplo</button>
          </div>
        </Card>
      )}
      <Card titulo="¿En qué se va tu plata?">
        {partes.map((x) => (
          <div key={x.n} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <Barra nombre={x.n} valor={`${porcentaje(x.v, base)}%`} pct={porcentaje(x.v, base)} color={x.c} />
            <small className="mut">{x.texto} {base ? (x.bien ? '¡Vas bien!' : x.mal) : ''}</small>
          </div>
        ))}
      </Card>
      <Card titulo="¿Debes mucho?">
        <span>
          {!deudas.some((d) => d.saldo > 0) ? 'No tienes deudas. ✅' : !r.ingresos ? 'Anota cuánto ganas este mes para saberlo.' : <>De cada <b>100 pesos</b> que ganas, <b>{n.pct}</b> se van en deudas. {n.pct <= 30 ? 'Estás tranquilo ✅' : n.pct <= 40 ? 'Ten cuidado ⚠️' : 'Es demasiado 🚨'}</>}
        </span>
        <button className="sec" onClick={() => ir('deudas', 1)}>Ver cómo salir</button>
      </Card>
      <Card titulo="Próximos pagos">
        {proximos.slice(0, 4).map((p, i) => <Fila key={i} titulo={p.nombre} detalle={cuando(p.fecha)} valor={pesos(p.monto)} />)}
        {!proximos.length && <span className="mut">No tienes pagos pendientes este mes.</span>}
      </Card>
      <Card titulo="Tus metas">
        {metas.map((m) => <Barra key={m.id} nombre={m.nombre} valor={`${porcentaje(m.ahorrado, m.objetivo)}%`} pct={porcentaje(m.ahorrado, m.objetivo)} color={m.tipo === 'emergencia' ? undefined : 'var(--a2)'} />)}
        {!metas.length && <span className="mut">Aún no tienes metas.</span>}
        <button className="pri" onClick={() => ir('metas')}>Ver metas</button>
      </Card>
      <Card titulo="Lo que gastaste cada mes" clase="ancho">
        <div className="columnas">
          {meses.map(({ m, g }) => (
            <div key={m} title={`${nombreMes(m)}: ${pesos(g)}`}>
              <i style={{ height: `${(g / max) * 80}%`, background: m === mes ? 'var(--pri)' : undefined }} />
              <span>{nombreMes(m, true)}</span>
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}
