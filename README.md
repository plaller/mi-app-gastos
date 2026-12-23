# App de gastos para tablet

Aplicación personal para registrar ingresos y gastos sin pagar una
suscripción. La hice porque descargué una app de gastos para mi tablet
y no me gustó que las funciones básicas estuvieran detrás de un pago.

![Resumen del mes](capturas/captura-inicio.png)

## Qué hace

- Registrar ingresos, gastos y transferencias (o pagos de tarjeta) con monto, fecha, categoría, cuenta y nota.
- Gestión de cuentas de débito/balance y tarjetas de crédito (límite, disponible, día de pago, edición y eliminación).
- Resumen del mes con saldo mensual o acumulado, total de ingresos y total de gastos.
- Desglose del mes dividido en semanas, para ver en qué semana se va el dinero.
- Presupuestos mensuales por categoría, metas (ahorro, prestado y otras) y gráficas de seguimiento.
- Exportación e importación de movimientos en `.csv` (compatible con Excel y Google Sheets).
- Respaldo completo y restauración en `.csv`, con recordatorio automático configurable.
- Interfaz amigable pensada para tablet, con un tema y animaciones características de cada mes.

![Gráficas](capturas/captura-graficas.png)

## Tecnologías

- HTML, CSS y JavaScript para la interfaz y la lógica.
- Capacitor 8 (con `@capgo/capacitor-file-sharer`) para empaquetado móvil y guardado de archivos en Android.
- Android Studio para compilar el APK e instalarlo en la tablet.

## Cómo probarla

- Descarga el APK desde la sección **Releases** de este repositorio e
  instálalo en un dispositivo Android, o
- abre `www/index.html` en el navegador para ver la interfaz web.

## Estado

Versión funcional en uso personal. Idea a futuro: gastos recurrentes.

## Autor

Brandon René Bárcenas Alvarado — ingeniero en sistemas.
Proyecto personal desarrollado con apoyo de IA para avanzar más rápido.