# Bitácora M2 · Diseño de la API de pedidos

## Herramienta usada
Claude Code.

## Cadena de prompts

### Paso 1 · Modelo de datos

- Prompt:

  ~~~text
  Comenzamos el paso 1 de la cadena incremental de diseño de la API de pedidos de Feria Andina.

  ## Rol

  Actuá como arquitecto de software especializado en APIs REST y modelado de datos.

  ## Objetivo

  Diseñar el modelo de datos necesario para gestionar cooperativas, productos y pedidos, considerando sus atributos, relaciones y reglas de negocio.

  ## Contexto

  Revisá AGENTS.md, README.md, api/src/, web/src/carrito/calcularTotal.ts, sus pruebas y la documentación existente.

  El backend utiliza Express 5 y TypeScript estricto.

  Los documentos de diseño y seguimiento ya están creados en:

  - docs/modulo2/api-pedidos.md
  - docs/modulo2/bitacora-m2.md

  El diseño debe respetar el alcance del MVP y las convenciones del proyecto.

  ## Restricciones

  - Mantener un modelo sencillo y adecuado para el MVP.
  - Distinguir los requisitos confirmados de los supuestos.
  - Considerar cantidades, precios, descuentos y totales.
  - Analizar si un pedido puede contener productos de diferentes cooperativas.
  - Analizar cómo conservar el precio de los productos al realizar un pedido.
  - Proponer los estados mínimos de un pedido.
  - No tomar decisiones de negocio definitivas sin mi aprobación.
  - No implementar código, migraciones, endpoints ni bases de datos.
  - No instalar dependencias.
  - No ejecutar git add, commit, push ni merge.
  - No avanzar al siguiente paso.

  ## Formato

  Presentá:

  1. Entidades y responsabilidades.
  2. Tabla de atributos, tipos y restricciones.
  3. Relaciones y cardinalidades.
  4. Diagrama entidad-relación en Mermaid.
  5. Reglas de negocio.
  6. Decisiones pendientes y alternativas propuestas.

  Mostrá el resultado en la conversación y esperá mi revisión y aprobación antes de escribirlo en los documentos.

  Una vez aprobado, incorporaremos el modelo a api-pedidos.md y registraremos el prompt utilizado, las revisiones y las correcciones reales en bitacora-m2.md.
  ~~~

- Qué propuso la IA:
  - Cuatro entidades (Cooperativa, Producto, Pedido y LineaPedido), con atributos, relaciones, diagrama Mermaid y reglas de negocio.
  - Una tabla que separaba los requisitos confirmados (prompt, plantilla de `api-pedidos.md`, `calcularTotal` y `AGENTS.md`) de los supuestos.
  - Decisiones pendientes D1 a D10, más la carga de cooperativas y productos y el tipo de identificador, cada una con su alternativa.

- Qué revisé:
  - Las entidades y sus responsabilidades.
  - Si un pedido puede incluir varias cooperativas y cómo tratar los carritos mixtos.
  - La conservación del precio histórico en las líneas.
  - La representación del dinero, los descuentos, los subtotales y el redondeo del total, y su coherencia con `calcularTotal` de M1.
  - La responsabilidad del cálculo oficial de los importes y el riesgo de desbordamiento.
  - Los límites de la cantidad.
  - Los datos del comprador, su exposición en logs y el uso de UUID frente a la autorización.
  - Los estados y sus transiciones.
  - El origen de precios y descuentos, la moneda, el stock, el motor de base de datos, la carga de cooperativas y productos, y los identificadores.

- Decisiones aprobadas:
  - Las cuatro entidades: Cooperativa, Producto, Pedido y LineaPedido.
  - Cada pedido pertenece a una única cooperativa, sin división automática de carritos mixtos por ahora.
  - Cada línea conserva el nombre, el precio y el descuento históricos.
  - Dinero en centavos enteros y descuentos en puntos básicos.
  - Solo nombre y contacto del comprador, sin cuentas de usuario.
  - Estados `pendiente`, `confirmado`, `entregado` y `cancelado`, con las transiciones propuestas.
  - Precios y descuentos definidos por el servidor.
  - ARS como moneda única.
  - Control de stock fuera del alcance actual.
  - Sin motor de base de datos por ahora.
  - Cooperativas y productos previamente cargados.
  - UUID como identificadores.

- Qué corregí y por qué:

  | Propuesta de la IA | Corrección | Motivo |
  |---|---|---|
  | Redondear cada línea y calcular el total como la suma de los subtotales redondeados. | Un solo redondeo final del total. | Respetar el comportamiento conceptual de `calcularTotal` de M1. |
  | Guardar `subtotalCentavos` redondeado en cada línea. | No almacenar subtotales redondeados; revisar su representación para que sea coherente con el total. | Los subtotales redondeados pueden generar inconsistencias con el total. |
  | Calcular en el servidor, sin mencionar los límites numéricos. | El backend es la fuente oficial de los importes, con aritmética segura y control de desbordamientos. | Garantizar cálculos correctos. |
  | Cantidad entera de 1 a 999. | Enteros positivos y seguros, sin el límite de 999. | El límite de 999 era arbitrario. |
  | No registrar los datos del comprador en logs. | Además, aclarar que los UUID no sustituyen la autorización y que el control de acceso queda pendiente de definición. | Evitar que el UUID se tome como mecanismo de seguridad. |
  | Moneda única sin definir. | ARS. | Decisión del equipo. |

  Cómo se aplicaron en `api-pedidos.md`:
  - Se eliminó `subtotalCentavos` de LineaPedido.
  - El importe exacto de cada línea se calcula como un entero en diezmilésimos de centavo (R4).
  - El total se redondea una sola vez al centavo, con la mitad hacia arriba (R5).
  - Los cálculos intermedios usan enteros de precisión arbitraria y el total debe ser un entero seguro (R7).
  - Se agregó la regla de que el UUID no autoriza el acceso (R13).

- Aprobación final:
  - El modelo de datos del Paso 1 quedó aprobado, con estas aclaraciones:
    - Se mantienen las restricciones de longitud de los campos de texto.
    - Se mantienen los atributos `activa` (Cooperativa) y `activo` (Producto).
    - Se mantienen las fechas de creación y actualización.
    - Se mantiene la restricción de que un producto no se repita dentro de un mismo pedido.
    - `BigInt` se usa solo para los cálculos internos; los importes expuestos en JSON son enteros seguros compatibles con `number`.
    - La persistencia y el control de acceso siguen como decisiones pendientes.
    - La arquitectura de Qatu se mantiene como referencia para los pasos siguientes.
  - Cambios aplicados en `api-pedidos.md`:
    - Las reglas R7 y la sección «Desbordamiento» limitan `BigInt` a los cálculos internos y exigen enteros seguros en JSON.
    - La fila «Aritmética» de las decisiones técnicas refleja lo mismo.
    - El origen de R2, R10 y R11 pasó de «Propuesta del Paso 1» a «Propuesta del Paso 1, aprobada».
  - El diagrama Mermaid no se validó con herramientas: la CLI de Mermaid no está instalada en el proyecto y no se instaló.

### Paso 2 · Contrato de endpoints

- Prompt:

  ~~~text
  Comenzamos el Paso 2 de la cadena incremental de diseño de la API de pedidos de Feria Andina.

  ## Rol

  Actuá como arquitecto de software especializado en diseño de APIs REST con Express y TypeScript.

  ## Objetivo

  Definir el contrato de los endpoints necesarios para crear pedidos, consultar un pedido por su identificador y modificar su estado.

  ## Contexto

  Utilizá como entrada obligatoria el modelo de datos aprobado en el Paso 1, documentado en:

  - docs/modulo2/api-pedidos.md
  - docs/modulo2/bitacora-m2.md

  Revisá también AGENTS.md y las convenciones actuales del repositorio.

  El modelo de datos, las relaciones y las reglas de negocio aprobadas en el Paso 1 deben mantenerse.

  Como decisión arquitectónica del equipo, utilizaremos los patrones de Qatu adaptados a Feria Andina. Para los contratos HTTP, considerá las siguientes convenciones:

  - Recursos bajo el prefijo /api.
  - Respuestas exitosas con una estructura uniforme: { data: ... }.
  - Respuestas de error con una estructura uniforme: { code, message, details? }.
  - Códigos de estado HTTP acordes con el resultado de cada operación.
  - Separación entre el contrato HTTP y las reglas de negocio internas.

  ## Endpoints requeridos

  Diseñá los contratos de:

  - POST /api/pedidos
  - GET /api/pedidos/:id
  - PATCH /api/pedidos/:id/estado

  ## Restricciones

  - Respetar todas las decisiones aprobadas en el Paso 1.
  - No modificar el modelo de datos sin identificar y justificar previamente la necesidad.
  - No aceptar precios, descuentos ni totales calculados por el cliente como valores autorizados.
  - El servidor debe calcular los importes utilizando los datos vigentes de los productos.
  - Los importes expuestos mediante JSON deben ser enteros seguros compatibles con number.
  - Respetar las transiciones de estado aprobadas.
  - No exponer datos personales innecesariamente.
  - Identificar las limitaciones relacionadas con el control de acceso pendiente, especialmente para consultar pedidos y modificar su estado.
  - No incorporar endpoints adicionales sin justificar su necesidad.
  - No seleccionar un motor de persistencia.
  - No incorporar autenticación, pagos ni control de stock como requisitos ya aprobados.
  - No desarrollar todavía la estructura interna de Express.
  - No implementar código ni instalar dependencias.
  - No modificar archivos todavía.
  - No ejecutar git add, commit, push ni merge.
  - No avanzar al Paso 3.

  ## Formato

  Para cada endpoint, presentá:

  1. Método HTTP y ruta.
  2. Objetivo y comportamiento.
  3. Parámetros de ruta, query y body, según corresponda.
  4. Tabla de campos con tipos, obligatoriedad y restricciones.
  5. Ejemplo JSON de petición.
  6. Ejemplo JSON de respuesta exitosa.
  7. Código HTTP de éxito.
  8. Posibles errores, códigos HTTP y condiciones que los generan.
  9. Reglas de negocio del Paso 1 relacionadas con la operación.

  Incluí además:

  - Una tabla resumen de los tres endpoints.
  - Las convenciones generales de las respuestas.
  - Un ejemplo completo del flujo de creación, consulta y cambio de estado de un pedido.
  - Las decisiones pendientes, alternativas y posibles inconsistencias detectadas.

  Diferenciá los requisitos confirmados de las nuevas propuestas.

  Presentá el resultado únicamente en la conversación y esperá mi revisión y aprobación antes de actualizar api-pedidos.md y bitacora-m2.md.
  ~~~

- Requisitos originales del paso:
  - Los tres endpoints de la plantilla: `POST /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado`.
  - Las convenciones de Qatu indicadas en el prompt: prefijo `/api`, `{ data }`, `{ code, message, details? }`, códigos HTTP acordes y separación entre contrato y reglas de negocio.
  - El modelo y las reglas del Paso 1, sin cambios.

- Qué propuso la IA:
  - Los contratos de los tres endpoints, sin cambios en el modelo de datos.
  - Códigos de error en español (por ejemplo, `PEDIDO_NO_ENCONTRADO`) y `details` con `campo` y `mensaje`.
  - Datos del comprador solo en la respuesta del POST.
  - Validación de `estado` limitada a `confirmado`, `entregado` y `cancelado`, con `pendiente` tratado como transición inválida.
  - `413` solo en POST y ningún caso para un tipo de contenido no admitido.
  - El ejemplo de respuesta de PATCH con las líneas abreviadas mediante un texto de relleno.
  - Las decisiones pendientes PD1 a PD11 y las inconsistencias I1 a I5.

- Qué revisé:
  - Los tres endpoints y la conservación del modelo del Paso 1.
  - Las decisiones PD1 a PD11.
  - La convención de errores frente a la arquitectura de Qatu.
  - El formato de la respuesta 404 para rutas inexistentes (I1).
  - La validación del estado y el tratamiento de `pendiente`.
  - Los códigos 413 y 415 y el encabezado `Location`.
  - El criterio entre 400, 409 y 422.
  - La representación del pedido en las respuestas y la completitud de los ejemplos.
  - La diferencia entre `calcularTotal` del frontend y el total de la API (I2).

- Decisiones aprobadas:

  | Decisión | Resultado |
  |---|---|
  | Endpoints | Se aprueban los tres. El modelo del Paso 1 se mantiene. |
  | PD1 | `cooperativaId` obligatorio al crear un pedido. |
  | PD2 | Rechazar campos desconocidos con `400`, incluidos los anidados. |
  | PD3 | `400` para validación, `409` para conflictos de estado y `422` para reglas de negocio. |
  | PD4 | Modificada: los datos del comprador no se devuelven en ninguno de los tres endpoints, tampoco en POST; se almacenan internamente. |
  | PD5 | `moneda` con el valor constante `ARS` en las respuestas. |
  | PD6 | Validar solo la longitud del contacto, sin formato específico por ahora. |
  | PD7 | `400` cuando el UUID tiene formato inválido. |
  | PD8 | API limitada al entorno local hasta definir el control de acceso; no está preparada para exposición pública. |
  | PD9 | Sin endpoints de productos ni cooperativas; documentar la limitación para el frontend. |
  | PD10 | Documentar el riesgo de pedidos duplicados; la idempotencia del POST queda pendiente. |
  | PD11 | No exponer subtotales redondeados por línea. |
  | I1 | Formato JSON uniforme para las rutas inexistentes, en lugar del HTML de Express. |

- Qué corregí y por qué:

  | Propuesta de la IA | Corrección | Motivo |
  |---|---|---|
  | Códigos de error en español; `details` con `campo` y `mensaje`. | Códigos técnicos en inglés, en mayúsculas y con snake_case, con la lista definida por el equipo (`INVALID_JSON`, `VALIDATION_ERROR`, `ORDER_NOT_FOUND`, etc.); mensajes en español; `details` con `field` y `message`. | Mantener las convenciones arquitectónicas de Qatu. |
  | Datos del comprador en la respuesta del POST. | No devolverlos en ningún endpoint. | No exponer datos personales (PD4 modificada). |
  | `estado` validado solo contra `confirmado`, `entregado` y `cancelado`. | Reconocer los cuatro estados del dominio: un estado desconocido da `400`, y una transición no permitida da `409`, incluidos volver a `pendiente` o pedir el mismo estado. | Corregir la inconsistencia con el estado `pendiente`. |
  | `413` solo en POST. | `413` en POST y PATCH. | La propuesta solo lo contemplaba en POST. |
  | Sin caso para un tipo de contenido no admitido. | `415 UNSUPPORTED_MEDIA_TYPE` cuando una petición que requiere JSON usa otro tipo de contenido. | La propuesta no lo contemplaba. |
  | Criterio general entre 400, 409 y 422. | Precisarlo en una tabla. | Pedido en la revisión. |
  | Ejemplos con formas distintas y una línea de relleno en PATCH. | Una representación común del pedido para POST, GET y PATCH, y ejemplos JSON completos. | No usar textos de relleno como elementos de `lineas`. |
  | Diferencia de `calcularTotal` listada como inconsistencia. | Documentar que `calcularTotal` puede diferir por usar coma flotante y que el total oficial es siempre el de la API. | Pedido en la revisión. |

  Se mantuvieron el encabezado `Location` en la respuesta `201`, los importes históricos, los enteros seguros, el cálculo oficial del backend y el requisito de atomicidad del cambio de estado, sin elegir persistencia.

- Limitaciones y decisiones pendientes:
  - Control de acceso: sin definir; cualquiera con el UUID puede consultar o cambiar el estado de un pedido.
  - Persistencia: sin motor elegido; de ella depende el mecanismo de atomicidad del PATCH.
  - Idempotencia del POST: pendiente; existe riesgo de pedidos duplicados.
  - Integración con el frontend: sin endpoints de productos y cooperativas, la web no puede obtener desde la API los datos para armar un pedido.
  - Datos del comprador: ni el comprador ni la cooperativa pueden recuperarlos desde la API.
  - Formato del contacto: solo se valida la longitud.
  - Límite concreto del cuerpo y configuración del parser JSON: para los Pasos 3 y 4 y la implementación.
  - Observación de la IA sin decisión en la revisión: `docs/referencias-arquitectura.md` está vacío, así que las convenciones de Qatu solo constan en los prompts (I4).

- Aprobación final:
  - Se aprobaron el contrato del Paso 2 y las correcciones aplicadas en `api-pedidos.md`.
  - Se aprobó la corrección del ejemplo de diferencia de redondeo con `calcularTotal`. La IA había usado `2.135`, un valor imposible en la API porque los precios son enteros en centavos. Se reemplazó por un producto de 427 centavos con 50 % de descuento, que da `2.13` en `calcularTotal` y 214 centavos en la API.
  - Decisión sobre `DUPLICATE_PRODUCT`: se mantiene en `422`, porque corresponde al incumplimiento de una regla de negocio aprobada en el Paso 1. La IA lo había dejado en `422`, pero planteó la duda de si debía ser `400`.
  - Corrección del criterio de clasificación de errores:

    | Propuesta de la IA | Corrección | Motivo |
    |---|---|---|
    | `400` para errores detectables sin consultar datos guardados; `422` para reglas de negocio. | `400` para errores de estructura, tipos, formatos y restricciones del contrato de entrada; `409` para conflictos con el estado actual del recurso; `422` para peticiones estructuralmente válidas que incumplen reglas de negocio, consulten o no datos almacenados. | La clasificación no debe depender de si una validación necesita acceder a la persistencia. |

  - Cambios aplicados en `api-pedidos.md`:
    - Se reescribieron las filas `400` y `422` de «Criterio de códigos de estado».
    - Se agregó una nota con el caso de `DUPLICATE_PRODUCT` como ejemplo.
    - Se actualizó la fila «Códigos de estado» de las decisiones técnicas.

### Paso 3 · Estructura en Express
- Prompt:
- Qué revisé:
- Qué corregí y por qué:

### Paso 4 · Validaciones y errores
- Prompt:
- Qué revisé:
- Qué corregí y por qué:

## Una decisión que tomó el equipo (y no la IA)

Usar como referencia la arquitectura de Qatu, un proyecto que el equipo desarrolló anteriormente.

- Decisión:
  - Monolito modular organizado por funcionalidades, con separación de responsabilidades en capas:
    - Routes: definición de endpoints.
    - Controllers: gestión de peticiones y respuestas HTTP.
    - Services: reglas de negocio.
    - Repositories: acceso a datos.
    - Schemas o validaciones: validación de entradas externas.
    - Shared: manejo centralizado de errores y componentes transversales.
- Justificación:
  - Reutilizar un patrón arquitectónico que el equipo ya aplicó en un proyecto anterior.
  - La separación por capas permite ubicar las reglas de negocio del Paso 1, como el cálculo del total y las transiciones de estado, en los servicios, y la validación de entradas externas en los schemas.
- Adaptación a Feria Andina:
  - Se reutilizan los patrones arquitectónicos, no el código, las dependencias ni las reglas de negocio de Qatu.
  - Se mantienen Express 5, TypeScript estricto y las herramientas existentes del proyecto.
  - La estructura detallada de carpetas y las responsabilidades específicas se desarrollarán en el Paso 3.
- Origen:
  - La decisión la tomó el equipo; la IA no la propuso.

## Qué skill usaría más y por qué
