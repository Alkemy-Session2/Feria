## Reflexiones — Módulo 4

### 1. ¿Qué caso borde no se te habría ocurrido sin la IA?

Uno de los casos que probablemente no habría considerado inicialmente es la creación simultánea de dos pedidos cuando solamente queda una unidad disponible de un producto.

La IA propuso comprobar que, ante dos solicitudes concurrentes, solamente una pueda completar el pedido y la otra reciba un error 409. Esto permitió evaluar la consistencia del stock y el funcionamiento de las transacciones de PostgreSQL, más allá de las pruebas secuenciales tradicionales.

### 2. ¿Qué caso propuso la IA que no tenía sentido?

La IA propuso una prueba de confirmación y cancelación concurrente de un mismo pedido, esperando que solamente una de las operaciones fuera exitosa.

Sin embargo, al revisar las reglas de negocio, identifiqué que ambas operaciones podrían ser válidas si primero se confirma el pedido y posteriormente se cancela. Por este motivo, descarté la expectativa original de la prueba.

Esto demuestra la importancia de validar las propuestas de la IA contra las reglas de negocio antes de implementarlas.

### 3. ¿Qué comentario de la IA te costó más evaluar?

*Pendiente de completar después del code review.*

### 4. ¿Qué regla nueva sumarías al AGENTS.md para que la IA no repita un problema de seguridad?

Agregaría una regla que obligue a mantener los controles de seguridad centralizados y a verificar que cualquier endpoint nuevo quede protegido por los middlewares correspondientes.

En este proyecto incorporé una regla específica para impedir que la IA elimine o evite el middleware `hostPermitido`, que debe ejecutarse antes de las rutas y los parsers.

También establecí que la validación debe utilizar el encabezado `Host` real, sin confiar en `X-Forwarded-Host`, y que cualquier ampliación de los hosts permitidos requiere autorización.

Esta medida reduce el riesgo de introducir regresiones de seguridad durante futuras modificaciones, aunque no reemplaza la necesidad de implementar autenticación y autorización.