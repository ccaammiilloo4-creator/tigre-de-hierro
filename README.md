<p align="center"><img src="app/assets/logo-sm.png" alt="Tigre de Hierro" width="180"></p>

# Tigre de Hierro — Sistema de gestión del gimnasio

Aplicación web para administrar el gimnasio: socios, membresías, pagos con comprobante, control de ingreso, planes y horario de clases. Funciona en el navegador (computador, tablet o celular), **no necesita servidor ni base de datos** y se publica gratis con GitHub Pages.

## Qué incluye

| Módulo | Qué hace |
|---|---|
| **Inicio** | Socios activos, por vencer y vencidos; ingresos del mes; asistencia de hoy; gráficos; renovaciones pendientes con botón de WhatsApp; clases y cumpleaños del día. |
| **Socios** | Alta, edición y búsqueda (sin importar tildes) por nombre, documento o teléfono; filtros por estado; ficha con historial de pagos y asistencias. |
| **Ingreso** | Recepción: escribe el nombre o documento + Enter. Bloquea el ingreso a membresías vencidas y ofrece renovar al instante. Evita ingresos duplicados el mismo día. |
| **Pagos** | Registro de pagos (efectivo, transferencia, Nequi, Daviplata, tarjeta), cálculo automático del nuevo vencimiento, comprobante imprimible con número consecutivo, totales por método y por mes. |
| **Planes** | Día, semana, mensual, trimestral, semestral y anual (precios de ejemplo, edítalos). |
| **Clases** | Horario semanal con entrenador, duración y cupo. |
| **Tienda** | Inventario y ventas de suplementos, ropa (con tallas), accesorios, bebidas y snacks. Productos con variante, precio, costo y stock mínimo; entrada de mercancía y ajuste de stock; ventas con varios productos, a un socio o de mostrador, con comprobante VT-0001; anular una venta devuelve el stock; historial de movimientos; alertas de stock bajo en Inicio. |
| **Ajustes** | Nombre del gimnasio, días de aviso, respaldo/restauración en JSON, exportación a CSV (socios, pagos, asistencia, productos y ventas; compatible con Excel) y datos de ejemplo (los productos y precios de ejemplo son ficticios). |

**Regla de vencimiento:** el vencimiento es el *último día válido*. Un plan de 30 días pagado hoy cubre hoy + 29 días. Si el socio renueva con días vigentes, los nuevos días se suman al final de su vencimiento actual; si ya venció, cuentan desde el día del pago.

## Probarlo en tu computador

Opción rápida: abre `app/index.html` con doble clic.
Opción recomendada (habilita instalación como app y modo sin conexión):

```bash
npm start          # sirve la carpeta app/ (te indica la dirección local)
```

En **Ajustes → Cargar datos de ejemplo** hay un gimnasio de muestra para explorar.

## Subirlo a GitHub y publicarlo

1. En github.com crea un repositorio vacío, por ejemplo `tigre-de-hierro`.
2. Desde la carpeta de este proyecto:

   ```bash
   git init
   git add .
   git commit -m "Sistema de gestión Tigre de Hierro"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/tigre-de-hierro.git
   git push -u origin main
   ```

3. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Cada `push` a `main` ejecuta los tests y publica el sitio en  
   `https://TU_USUARIO.github.io/tigre-de-hierro/`

> En cuentas gratuitas GitHub Pages requiere repositorio público. Eso expone el **código**, no los datos del gimnasio (ver abajo). Aun así, **nunca subas al repositorio un respaldo JSON ni un CSV**: contienen datos personales de los socios (el `.gitignore` ya los excluye).

## Dónde se guardan los datos (importante)

- Los datos viven en el **navegador del equipo** donde se usa el sistema (`localStorage`). El sitio publicado en GitHub contiene solo el programa, nunca la información de los socios.
- Cada navegador/equipo tiene sus propios datos: no se sincronizan entre recepción y celular. Para pasar la información de un equipo a otro, usa **Ajustes → Descargar respaldo** y luego **Restaurar respaldo**.
- Si se borran los datos del navegador, se pierde la información. **Descarga un respaldo con frecuencia** (por ejemplo, cada semana) y guárdalo fuera del repositorio.
- No hay inicio de sesión: cualquiera que abra el sistema en ese navegador ve los datos. Úsalo en un equipo de recepción de confianza.

## Cuando necesites más

Si luego quieren varios usuarios (administrador, recepción, entrenadores), acceso desde varios dispositivos a los mismos datos o cobros en línea, el siguiente paso es conectar un backend (por ejemplo Supabase o Firebase). La lógica de `app/js/core.js` ya está separada y probada para reutilizarla.

## Estructura

```
app/
  index.html            Página principal
  css/styles.css        Estilos (colores de marca en :root)
  js/core.js            Lógica pura: fechas, vencimientos, WhatsApp (con tests)
  js/store.js           Almacenamiento local
  js/ui.js              Utilidades de interfaz (modales, avisos, CSV)
  js/app.js             Vistas y acciones
  assets/               Logo e íconos
  manifest.webmanifest  Instalable como app (PWA)
  sw.js                 Funciona sin conexión
tests/core.test.js      Tests de la lógica (npm test)
.github/workflows/      Tests + despliegue a GitHub Pages
```

## Personalizar

- **Colores:** variables `--gold`, `--bg`, etc. al inicio de `app/css/styles.css`.
- **Logo:** reemplaza los archivos de `app/assets/` conservando los nombres.
- **Planes, precios, clases, nombre y días de aviso:** desde la propia aplicación.
- **Mensaje de WhatsApp** para renovaciones: función `reminderMessage` en `app/js/app.js`.

## Tests

```bash
npm test
```
