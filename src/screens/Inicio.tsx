import type { PropsPantalla } from '../App'
import { cargarEjemplo } from '../db'
import { fechaDelMes, mesDe, nombreMes, pesos, porcentaje, resumenMes, sumarMeses } from '../calc'
import { Barra, Card, Fila } from '../ui'

export default function Inicio({ datos, tab, abrir, ir }: PropsPantalla) {
  const { movimientos, fijos, deudas, metas, hoy } = datos
  const mes = mesDe(hoy)
  const r = resumenMes(movimientos, mes)

  const proximos = [
    ...fijos.filter((f) => f.tipo === 'gasto').map((f) => ({ nombre: f.desc, dia: f.dia, monto: f.monto, ya: f.ultimo === mes })),
    ...deudas.filter((d) => d.saldo > 0).map((d) => ({ nombre: d.nombre, dia: d.dia, monto: Math.min(d.cuota, d.saldo), ya: movimientos.some((m) => m.deudaId === d.id && mesDe(m.fecha) === mes) }))
  ]
    .filter((p) => !p.ya)
    .map((p) => ({ ...p, fecha: fechaDelMes(mes, p.dia) }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const dias = (f: string) => Math.round((Date.parse(f) - Date.parse(hoy)) / 86_400_000)
  const cuando = (f: string) => { const n = dias(f); return n < 0 ? `Sin registrar · venció el ${Number(f.slice(8))}` : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días` }

  if (tab === 1) {
    const emergencia = metas.find((m) => m.tipo === 'emergencia')
    const alertas = [
      ...proximos.filter((p) => dias(p.fecha) <= 5).map((p) => ({ t: p.nombre, s: cuando(p.fecha), v: pesos(p.monto) })),
      ...(r.disponible < 0 ? [{ t: 'Gastaste más de lo que ingresó', s: nombreMes(mes), v: pesos(r.disponible) }] : []),
      ...(emergencia && porcentaje(emergencia.ahorrado, emergencia.objetivo) < 50 ? [{ t: 'Fondo de emergencia bajo', s: 'Menos de la mitad de la meta', v: `${porcentaje(emergencia.ahorrado, emergencia.objetivo)}%` }] : [])
    ]
    return (
      <Card titulo="Para revisar" clase="ancho">
        {alertas.length ? alertas.map((a, i) => <Fila key={i} titulo={a.t} detalle={a.s} valor={a.v} />) : <span className="mut">Todo al día. No hay alertas.</span>}
      </Card>
    )
  }

  const base = r.ingresos || r.gastado
  const partes = [['Fijos', r.fijo, 'var(--pri)'], ['Variables', r.variable, 'var(--a3)'], ['Ahorro', r.ahorro, 'var(--a2)']] as const
  let desde = 0
  const gradiente = partes.map(([, v, c]) => { const a = desde; desde += base ? (v / base) * 100 : 0; return `${c} ${a}% ${desde}%` }).join(',')
  const meses = [5, 4, 3, 2, 1, 0].map((i) => sumarMeses(mes, -i)).map((m) => ({ m, g: resumenMes(movimientos, m).gastado }))
  const max = Math.max(1, ...meses.map((x) => x.g))
  const vacio = !movimientos.length && !deudas.length && !metas.length && !fijos.length

  return (
    <>
      <Card titulo={`Disponible en ${nombreMes(mes)}`} clase="hero ancho">
        <div className="display grande">{pesos(r.disponible)}</div>
        <span>Ingresos {pesos(r.ingresos)} · Usado {pesos(r.gastado)}</span>
      </Card>
      {vacio && (
        <Card titulo="Empieza aquí" clase="ancho">
          <span>Registra tu primer ingreso, o mira la app con datos ficticios.</span>
          <div className="entre">
            <button className="pri" onClick={() => ir('mov', 1)}>Registrar ingreso</button>
            <button className="sec" onClick={() => abrir({ titulo: 'Datos de ejemplo', resumen: () => '¿Llenar este perfil con datos ficticios? Luego puedes borrarlos desde Ajustes.', confirmar: () => cargarEjemplo(datos.perfil.id!) })}>Ver con datos de ejemplo</button>
          </div>
        </Card>
      )}
      <Card titulo="Regla 50/30/20" ayuda="Hasta 50% en lo necesario (incluye deudas), 30% en gustos y al menos 20% en ahorro.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div className="dona" style={{ background: `conic-gradient(${gradiente}, var(--line) ${desde}% 100%)` }}>
            <div><b className="display" style={{ fontSize: 22 }}>{porcentaje(r.gastado, base)}%</b><small className="mut">usado</small></div>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {partes.map(([n, v, c]) => (
              <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <i style={{ width: 10, height: 10, borderRadius: 3, background: c }} /><span style={{ flex: 1 }}>{n}</span><b>{porcentaje(v, base)}%</b>
              </div>
            ))}
          </div>
        </div>
      </Card>
      <Card titulo="Próximos pagos">
        {proximos.slice(0, 4).map((p, i) => <Fila key={i} titulo={p.nombre} detalle={cuando(p.fecha)} valor={pesos(p.monto)} />)}
        {!proximos.length && <span className="mut">No tienes pagos pendientes este mes.</span>}
      </Card>
      <Card titulo="Gasto por mes">
        <div className="columnas">
          {meses.map(({ m, g }) => (
            <div key={m} title={`${nombreMes(m)}: ${pesos(g)}`}>
              <i style={{ height: `${(g / max) * 80}%`, background: m === mes ? 'var(--pri)' : undefined }} />
              <span>{nombreMes(m, true)}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card titulo="Tus metas">
        {metas.map((m) => <Barra key={m.id} nombre={m.nombre} valor={`${porcentaje(m.ahorrado, m.objetivo)}%`} pct={porcentaje(m.ahorrado, m.objetivo)} color={m.tipo === 'vivienda' ? 'var(--a2)' : undefined} />)}
        {!metas.length && <span className="mut">Aún no tienes metas.</span>}
        <button className="pri" onClick={() => ir('metas')}>Ver metas</button>
      </Card>
    </>
  )
}
