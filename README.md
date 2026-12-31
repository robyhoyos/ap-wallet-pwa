# AP Wallet

Aplicación web (PWA) de finanzas familiares que **funciona sin internet**: los datos se guardan en el dispositivo, sin servidor ni cuentas.

## Funciones
- Lenguaje sencillo: cada término financiero se explica con ejemplos.
- Ingresos y gastos por mes, con pagos que se repiten y se anotan solos.
- Regla 50/30/20, alertas y próximos pagos.
- Deudas con plan **bola de nieve** o **avalancha**, abono extra y nivel de endeudamiento.
- Metas de casa, carro, moto, lote, estudio, viaje e imprevistos, con fecha estimada.
- Reunión en familia: acuerdos y próximas reuniones.
- Perfiles con clave, tres paletas, copia de seguridad (exportar y restaurar).
- Instalable en celular y computador.

## Tecnología
React · TypeScript · Vite · Dexie (IndexedDB) · vite-plugin-pwa · Vitest

```bash
npm install
npm run dev      # desarrollo
npm test         # pruebas de los cálculos
npm run build    # genera dist/
```

## Decisiones técnicas
- **Sin backend:** la app debe servir sin conexión y los datos financieros no salen del dispositivo. Por eso se publica como sitio estático.
- **Cálculos separados** (`src/calc.ts`) y cubiertos con pruebas. El plan de deudas simula todas las deudas a la vez: la cuota liberada pasa a la siguiente solo cuando la anterior termina.
- **Cambios en dos pasos:** llenar, Guardar y confirmar.

## Limitaciones
- La clave separa perfiles en el dispositivo, pero **no cifra** los datos ni la copia exportada.
- Si se borran los datos del navegador se pierde la información: hay que exportar copias.
- Las proyecciones son estimaciones; no incluyen seguros, rendimientos ni cambios de precio.
