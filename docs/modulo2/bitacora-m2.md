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

  ~~~text
  Comenzamos el Paso 3 de la cadena incremental de diseño de la API de pedidos de Feria Andina.

  ## Rol

  Actuá como arquitecto de software especializado en aplicaciones backend con Express, TypeScript, arquitectura modular y separación de responsabilidades.

  ## Objetivo

  Diseñar la estructura interna del backend necesaria para implementar los endpoints aprobados en el Paso 2, definiendo los módulos, archivos, responsabilidades, dependencias y flujo de ejecución de las peticiones HTTP.

  ## Contexto

  Utilizá como entradas obligatorias los resultados aprobados de los pasos anteriores:

  - docs/modulo2/api-pedidos.md
  - docs/modulo2/bitacora-m2.md

  Utilizá también como referencia arquitectónica:

  - docs/modulo2/referencias-arquitectura.md

  Verificá que el documento de referencia tenga contenido antes de utilizarlo. Si está vacío o no existe, informalo y no inventes su contenido.

  Revisá el estado actual del repositorio, especialmente:

  - AGENTS.md
  - api/src/app.ts
  - api/src/server.ts
  - api/src/app.test.ts
  - api/package.json
  - api/tsconfig.json

  El backend utiliza Express 5, TypeScript estricto, módulos ESM y node:test.

  Como decisión del equipo, adoptamos un monolito modular organizado por funcionalidades y capas, tomando como referencia la arquitectura de Qatu.

  La intención es reutilizar sus patrones arquitectónicos, no copiar directamente su implementación, dependencias ni reglas de negocio.

  ## Aspectos que debe cubrir el diseño

  ### 1. Organización del backend

  Proponer una estructura de carpetas y archivos organizada por funcionalidades:

  - Cooperativas.
  - Productos.
  - Pedidos.
  - Componentes compartidos.

  Considerar las siguientes responsabilidades:

  - Routes.
  - Controllers.
  - Services.
  - Repositories.
  - Modelos y tipos del dominio.
  - Schemas o mecanismos de validación.
  - Middlewares.
  - Manejo centralizado de errores.

  No crear capas vacías o innecesarias. Justificar qué capas necesita cada módulo según los endpoints aprobados.

  ### 2. Responsabilidades y dependencias

  Definir qué responsabilidad tiene cada componente y qué dependencias puede utilizar.

  Considerar:

  - Los controllers gestionan las peticiones y respuestas HTTP.
  - Los services contienen las reglas de negocio.
  - Los repositories abstraen el acceso a datos.
  - Los modelos representan las entidades aprobadas.
  - Las validaciones de entrada se mantienen separadas de las reglas de negocio.
  - Los services no deben depender de Express ni de una implementación concreta de persistencia.

  Evaluar el uso de interfaces e inyección de dependencias sin incorporar frameworks adicionales.

  ### 3. Flujo de ejecución

  Describir el recorrido completo de una petición para:

  - POST /api/pedidos
  - GET /api/pedidos/:id
  - PATCH /api/pedidos/:id/estado

  Identificar qué componente ejecuta cada responsabilidad, incluyendo:

  - Validación de entradas.
  - Consulta de cooperativas y productos.
  - Verificación de productos repetidos.
  - Cálculo oficial de importes con BigInt.
  - Conservación de precios históricos.
  - Creación del pedido y sus líneas.
  - Consulta de pedidos.
  - Verificación de transiciones.
  - Actualización atómica del estado.
  - Construcción de respuestas sin datos personales.
  - Propagación y manejo de errores.

  ### 4. Persistencia

  Diseñar las responsabilidades y los contratos conceptuales de los repositories sin seleccionar todavía un motor de base de datos.

  Considerar cómo garantizar:

  - La creación atómica de un pedido y sus líneas.
  - La actualización atómica del estado.
  - La independencia de los services respecto de la persistencia.

  No definir implementaciones concretas de almacenamiento.

  ### 5. Configuración de Express

  Proponer cómo se organizarán app.ts y server.ts, respetando la separación existente.

  Definir conceptualmente el orden de registro de:

  - Parser JSON.
  - Middlewares necesarios.
  - Routes.
  - Middleware de rutas inexistentes.
  - Middleware centralizado de errores.

  Considerar las capacidades nativas de Express 5 para la propagación de errores asíncronos antes de proponer wrappers adicionales.

  El detalle de las validaciones y la implementación del manejo de errores se desarrollará en el Paso 4.

  ### 6. Estrategia de pruebas

  Proponer cómo organizar las pruebas unitarias y de integración de acuerdo con las herramientas existentes.

  Considerar:

  - Pruebas de services con repositories de prueba.
  - Pruebas de cálculo y reglas de negocio.
  - Pruebas de integración de los endpoints.
  - Pruebas de transiciones de estado.
  - Pruebas de respuestas y errores HTTP.

  Revisar si el comando actual de pruebas permite descubrir archivos dentro de subdirectorios y documentar cualquier ajuste futuro necesario.

  ## Restricciones

  - Mantener el modelo de datos y los contratos HTTP aprobados.
  - Mantener las reglas R1 a R13.
  - No incorporar endpoints adicionales.
  - No seleccionar una base de datos, ORM o herramienta de migraciones.
  - No incorporar autenticación, pagos ni stock.
  - Mantener el control de acceso como decisión pendiente y la API limitada al entorno local.
  - No asumir que las dependencias de Qatu están disponibles en Feria Andina.
  - No introducir complejidad innecesaria para el MVP.
  - No implementar código.
  - No crear archivos de implementación.
  - No instalar dependencias.
  - No modificar los documentos existentes todavía.
  - No modificar las skills.
  - No ejecutar git add, commit, push ni merge.
  - No avanzar al Paso 4.

  ## Formato

  Presentá:

  1. Análisis de la arquitectura actual del repositorio.
  2. Patrones de Qatu que se reutilizarán, cuáles se adaptarán y cuáles quedan fuera del alcance.
  3. Árbol de carpetas y archivos propuestos.
  4. Tabla de responsabilidades por componente.
  5. Diagrama de componentes y dependencias en Mermaid.
  6. Diagramas de secuencia para los tres endpoints.
  7. Contratos conceptuales de los repositories.
  8. Orden de configuración de Express.
  9. Estrategia de pruebas.
  10. Decisiones pendientes, alternativas y riesgos.

  Diferenciá las decisiones previamente aprobadas de las nuevas propuestas arquitectónicas.

  Mostrá el resultado únicamente en la conversación y esperá mi revisión y aprobación antes de actualizar api-pedidos.md y bitacora-m2.md.
  ~~~

- Referencia de Qatu:
  - El prompt indicaba `docs/modulo2/referencias-arquitectura.md`, que no existía. El único documento de referencia, `docs/referencias-arquitectura.md`, estaba vacío (0 bytes).
  - No se consultó ninguna guía de Qatu: el diseño usó únicamente las convenciones arquitectónicas indicadas por el equipo en los prompts.

- Verificaciones de la IA antes de proponer:
  - En una copia aislada, fuera del repositorio, el script `tsx --test src/*.test.ts` no descubría pruebas en subdirectorios; el patrón `"src/**/*.test.ts"` entre comillas sí.
  - Con Express 5.3.0: JSON inválido produce `entity.parse.failed` (400); un cuerpo mayor de 100 kB, `entity.too.large` (413); `text/plain` o la falta de `Content-Type` no producen error y dejan `req.body` como `undefined`; un handler `async` que lanza llega al middleware de errores sin wrapper; el `message` del error de parseo incluye fragmentos del cuerpo.

- Qué propuso la IA:
  - Monolito con `modules/` (cooperativas, productos y pedidos) y `shared/`. Solo pedidos con todas las capas; cooperativas y productos con modelo e interfaz de repositorio.
  - Nombres en español para los componentes transversales: `crearApp`, `crearPedidosService`, `ErrorApp`, `exigirJson`, `rutaNoEncontrada`, `manejarErrores`, `pedido.respuesta.ts` y `pedido.calculo.ts`.
  - `ErrorApp` y su tabla de estados en un solo archivo, `shared/errores.ts`.
  - Parser JSON global en `app.ts`, antes de las rutas, y `exigirJson` dentro del router.
  - Interfaces asíncronas de repositorio, con creación atómica y actualización condicional por estado esperado.
  - Inyección de dependencias con funciones fábrica, reloj y generador de UUID.
  - Diagramas de componentes y de secuencia.
  - Estrategia de pruebas con repositorios simulados y el ajuste del script de pruebas.
  - Decisiones pendientes PD-A a PD-H y riesgos.

- Qué revisé:
  - El diseño general del monolito modular y la separación de responsabilidades.
  - Las decisiones PD-A a PD-H.
  - La nomenclatura de archivos y componentes.
  - La organización de carpetas: interfaces de repositorio, implementaciones provisionales, seeds y errores compartidos.
  - El orden de procesamiento de POST y PATCH y el registro del parser JSON.
  - La atomicidad y cómo la cumpliría el adaptador en memoria.
  - La estrategia de pruebas.
  - La representación de los errores en los diagramas de secuencia.

- Decisiones aprobadas:

  | Decisión | Resultado |
  |---|---|
  | Diseño general | Monolito modular con separación de responsabilidades. Se mantienen el modelo, las reglas y los contratos aprobados. |
  | PD-A | Repositorios en memoria como implementación provisional para el entorno local. Los datos se pierden al reiniciar; no es una elección definitiva de base de datos. |
  | PD-B | Datos ficticios precargados, separados de la lógica de negocio en archivos de seed. |
  | PD-C | Función fábrica `createApp(dependencies)` para inyectar dependencias y facilitar las pruebas. |
  | PD-D | Validación manual o Zod: pendiente, se evaluará en el Paso 4. |
  | PD-E | Se mantienen `modules/` y los sufijos de archivo por responsabilidad. |
  | PD-F | `AppError` independiente de Express, con la traducción de códigos a estados HTTP en un archivo separado. |
  | PD-G | Se aprueba el futuro ajuste de los scripts de pruebas al patrón recursivo verificado. |
  | PD-H | Límite explícito de 100kb para los cuerpos JSON. |

- Qué corregí y por qué:

  | Propuesta de la IA | Corrección | Motivo |
  |---|---|---|
  | Componentes transversales con nombres en español (`crearApp`, `ErrorApp`, `exigirJson`, `rutaNoEncontrada`, `manejarErrores`, `pedido.respuesta.ts`, `pedido.calculo.ts`). | Entidades, módulos y campos del contrato en español; componentes transversales y funciones fábrica en inglés: `createApp`, `createPedidosService`, `AppError`, `requireJson.ts`, `notFound.ts`, `errorHandler.ts`, `pedido.mapper.ts`, `pedido.calculation.ts` y `validation.ts` si corresponde según el Paso 4. | Convención de nomenclatura definida por el equipo. |
  | `shared/errores.ts` con el error y la tabla de estados juntos. | `shared/errors/AppError.ts` y `shared/errors/errorStatus.ts` por separado; middlewares en `shared/middlewares/`. | Separar el error de su traducción a HTTP (PD-F). |
  | Sin ubicación para las implementaciones provisionales ni para los datos precargados. | `infrastructure/persistence/memory/` para los repositorios en memoria e `infrastructure/seeds/` para los datos ficticios; interfaces dentro de sus módulos. | Separar los datos de seed de la lógica de negocio (PD-A, PD-B). |
  | Parser JSON global antes de las rutas, con `exigirJson` en el router. | En POST y PATCH: `requireJson` → `express.json` con límite de 100kb → controller → schemas → service → mapper. Parser solo en las rutas que necesitan cuerpo JSON. | Decisión de la revisión sobre el orden de procesamiento. |
  | Contrato de atomicidad sin detallar cómo lo cumpliría la implementación provisional. | Definir cómo el adaptador en memoria cumple la creación atómica y la actualización condicional, sin introducir una base de datos. | Requerido al aprobar PD-A. |
  | Pruebas sin un caso específico para el mapper. | Pruebas del mapper que garanticen que no se exponen los datos personales del comprador. | Proteger los datos personales (PD4 del Paso 2). |
  | Pruebas con repositorios simulados sin distinguirlas de las de atomicidad. | Diferenciar las pruebas con repositorios simulados de las pruebas de atomicidad de las implementaciones concretas. | Los repositorios simulados no verifican la atomicidad real del almacenamiento. |
  | Diagramas de secuencia donde, después de un bloque de error, la ejecución continuaba fuera de ese bloque. | Ramas de éxito y error anidadas, sin continuar después de responder con un error. | Los diagramas deben representar correctamente las ramas de éxito y error. |

  Se mantuvieron sin cambios: la desactivación de `x-powered-by`, la escucha solo en `127.0.0.1`, la ausencia de wrappers asíncronos, las interfaces asíncronas de repositorio, la actualización condicional por estado esperado, la independencia de los services y la inyección de repositorios, reloj y generador de UUID en las pruebas.

- Limitaciones y decisiones pendientes:
  - Persistencia definitiva: sin motor de base de datos elegido; el adaptador en memoria pierde los datos al reiniciar y solo sirve para un proceso.
  - Mecanismo de validación: manual o Zod, a decidir en el Paso 4.
  - Control de acceso: sigue pendiente; la API se mantiene limitada al entorno local.
  - Scripts de pruebas y adaptación de `app.test.ts` a `createApp`: se aplicarán al comenzar la implementación.
  - Documento de referencia de Qatu: sigue vacío.

- Aprobación final:
  - Se aprobaron el diseño arquitectónico del Paso 3 y las correcciones aplicadas en `api-pedidos.md`.
  - Se aprobaron estos detalles, que la IA agregó dentro de la estructura aprobada y que no estaban en la revisión:
    - Datos precargados separados en `cooperativas.seed.ts` y `productos.seed.ts`.
    - `now` y `generateId` como nombres de las dependencias inyectadas.
    - La prueba `errorStatus.test.ts`.
    - Pruebas específicas de atomicidad del repositorio en memoria.
    - El aislamiento de los datos mediante copias.
    - La documentación de las limitaciones del almacenamiento en memoria y de su funcionamiento en un único proceso.
  - Corrección de nomenclatura:

    | Propuesta de la IA | Corrección | Motivo |
    |---|---|---|
    | `cooperativas.memory.ts`, `productos.memory.ts`, `pedidos.memory.ts` y `pedidos.memory.test.ts`. | `cooperativas.memory.repository.ts`, `productos.memory.repository.ts`, `pedidos.memory.repository.ts` y `pedidos.memory.repository.test.ts`. | Mantener una convención consistente entre las interfaces de repositorios y sus implementaciones concretas. |

  - Cambios aplicados en `api-pedidos.md`:
    - Se renombraron los cuatro archivos en el árbol de carpetas y en la tabla de la estrategia de pruebas.
    - En la tabla de responsabilidades, las interfaces figuran como `modules/*/*.repository.ts` y las implementaciones como `infrastructure/persistence/memory/*.memory.repository.ts`. Así, el patrón de las interfaces no abarca también a las implementaciones.
    - Se agregó a «Nomenclatura» y a la fila de las decisiones técnicas el patrón `<módulo>.<tecnología>.repository.ts`, con el módulo en español y la tecnología y el sufijo en inglés.

### Paso 4 · Validaciones y errores

- Prompt:

  ~~~text
  Comenzamos el Paso 4 de la cadena incremental de diseño de la API de pedidos de Feria Andina.

  ## Rol

  Actuá como arquitecto de software especializado en APIs REST, Express 5, TypeScript, validación de datos y manejo centralizado de errores.

  ## Objetivo

  Definir detalladamente las validaciones, las reglas de negocio y el mecanismo de manejo de errores necesarios para implementar los endpoints aprobados, respetando la arquitectura definida en el Paso 3.

  Este es el último paso de diseño antes de la futura implementación.

  ## Contexto

  Utilizá como entradas obligatorias los resultados aprobados de los tres pasos anteriores, documentados en:

  - docs/modulo2/api-pedidos.md
  - docs/modulo2/bitacora-m2.md

  Revisá también:

  - AGENTS.md
  - api/src/app.ts
  - api/src/server.ts
  - api/src/app.test.ts
  - api/package.json
  - api/tsconfig.json
  - .agents/skills/nuevo-endpoint/SKILL.md

  El proyecto utiliza Express 5, TypeScript estricto, módulos ESM y node:test.

  La arquitectura aprobada es un monolito modular organizado por funcionalidades y capas, con interfaces de repositorios, adaptadores provisionales en memoria, inyección de dependencias y manejo centralizado de errores.

  Los endpoints aprobados son:

  - POST /api/pedidos
  - GET /api/pedidos/:id
  - PATCH /api/pedidos/:id/estado

  Mantener todas las decisiones aprobadas en los pasos anteriores.

  La elección entre validación manual y Zod permanece pendiente. Como referencia de experiencia previa, Qatu utiliza Zod para validar entradas y centralizar los errores de validación.

  ## Aspectos que debe cubrir el diseño

  ### 1. Mecanismo de validación

  Comparar las siguientes alternativas:

  - Validaciones manuales con TypeScript.
  - Validaciones declarativas mediante Zod.

  Evaluar:

  - Complejidad de implementación.
  - Validación en tiempo de ejecución.
  - Inferencia de tipos.
  - Validación de objetos y arrays anidados.
  - Rechazo de campos desconocidos.
  - Transformación y normalización de datos.
  - Generación de errores estructurados.
  - Facilidad de mantenimiento y pruebas.
  - Dependencias adicionales.

  Recomendar una alternativa y justificarla según el alcance del MVP.

  No instalar ninguna dependencia.

  ### 2. Validaciones HTTP

  Definir las responsabilidades de requireJson y express.json.

  Considerar:

  - Content-Type ausente o no admitido.
  - Content-Type application/json con parámetros válidos.
  - JSON mal formado.
  - Cuerpo ausente o vacío.
  - Valores JSON que no sean objetos cuando el contrato exige un objeto.
  - Límite explícito de 100kb.
  - Errores generados por el parser de Express.
  - Orden de ejecución de los middlewares.
  - Rutas inexistentes.

  Identificar posibles casos límite o ambigüedades del contrato sin modificarlo unilateralmente.

  ### 3. Validaciones de entrada por endpoint

  Definir una matriz detallada para POST /api/pedidos, GET /api/pedidos/:id y PATCH /api/pedidos/:id/estado.

  Para cada campo indicar:

  - Ubicación.
  - Tipo esperado.
  - Obligatoriedad.
  - Restricciones.
  - Normalización permitida.
  - Valores válidos e inválidos.
  - Código de error.
  - Estado HTTP.
  - Componente responsable de la validación.

  Considerar especialmente:

  - UUID válidos.
  - Objetos y arrays obligatorios.
  - Campos desconocidos en todos los niveles.
  - Longitudes de nombre y contacto.
  - Eliminación de espacios en los extremos.
  - Cantidades enteras, positivas y seguras.
  - Rechazo de conversiones implícitas de tipos.
  - Los cuatro estados reconocidos del dominio.

  Mantener DUPLICATE_PRODUCT como regla de negocio con HTTP 422, no como error de estructura.

  ### 4. Validaciones de negocio

  Definir cómo se verifican las reglas R1 a R13 dentro de los services y componentes del dominio.

  Considerar:

  - Existencia y disponibilidad de cooperativas.
  - Existencia y disponibilidad de productos.
  - Pertenencia de productos a la cooperativa.
  - Productos repetidos.
  - Conservación de precios y descuentos históricos.
  - Cálculo exacto mediante BigInt.
  - Redondeo único del total.
  - Importes fuera del rango seguro de JavaScript.
  - Existencia del pedido.
  - Transiciones de estado permitidas.
  - Actualización condicional y atómica.
  - Conflictos por modificaciones concurrentes.
  - Protección de datos personales.

  Definir un orden de evaluación coherente cuando una petición incumple varias reglas simultáneamente.

  No trasladar reglas de negocio a los controllers ni a los schemas.

  ### 5. Manejo centralizado de errores

  Diseñar conceptualmente las responsabilidades de:

  - shared/errors/AppError.ts
  - shared/errors/errorStatus.ts
  - shared/middlewares/errorHandler.ts
  - shared/middlewares/notFound.ts
  - shared/middlewares/requireJson.ts

  Mantener AppError independiente de Express.

  La traducción de los códigos de error a estados HTTP debe permanecer en la capa correspondiente.

  Considerar los errores de validación, los errores de negocio, los errores del parser JSON y los errores inesperados.

  No exponer stack traces, detalles internos, valores recibidos ni datos personales.

  Evaluar cómo manejar errores del parser no contemplados explícitamente, sin modificar el catálogo aprobado sin autorización.

  ### 6. Catálogo de errores

  Mantener los 13 códigos aprobados:

  - INVALID_JSON
  - VALIDATION_ERROR
  - ORDER_NOT_FOUND
  - ROUTE_NOT_FOUND
  - INVALID_STATE_TRANSITION
  - PAYLOAD_TOO_LARGE
  - UNSUPPORTED_MEDIA_TYPE
  - COOPERATIVE_UNAVAILABLE
  - PRODUCT_UNAVAILABLE
  - PRODUCT_COOPERATIVE_MISMATCH
  - DUPLICATE_PRODUCT
  - AMOUNT_OUT_OF_RANGE
  - INTERNAL_ERROR

  Para cada código indicar:

  - Estado HTTP.
  - Condición que lo genera.
  - Componente responsable.
  - Mensaje de respuesta en español.
  - Si admite details.
  - Ejemplo JSON completo.

  Mantener la estructura uniforme:

  { code, message, details? }

  Los elementos de details deben utilizar field y message.

  ### 7. Estrategia de pruebas

  Proponer una matriz de casos de prueba para validar el comportamiento de los tres endpoints.

  Incluir:

  - Casos exitosos.
  - Campos ausentes.
  - Tipos incorrectos.
  - Valores límite.
  - Campos desconocidos.
  - JSON inválido.
  - Content-Type no admitido.
  - Cuerpos demasiado grandes.
  - Productos inexistentes o inactivos.
  - Productos repetidos.
  - Productos de diferentes cooperativas.
  - Importes fuera de rango.
  - Pedidos inexistentes.
  - Transiciones inválidas.
  - Actualizaciones concurrentes.
  - Errores inesperados.
  - Ausencia de datos personales en respuestas y errores.

  Diferenciar las pruebas unitarias, de integración HTTP y de los adaptadores en memoria.

  No implementar las pruebas todavía.

  ## Restricciones

  - Mantener el modelo de datos aprobado.
  - Mantener los contratos HTTP aprobados.
  - Mantener la arquitectura aprobada.
  - Mantener las reglas R1 a R13.
  - No incorporar nuevos endpoints.
  - No seleccionar una base de datos definitiva.
  - No incorporar autenticación, pagos ni stock.
  - Mantener la API limitada al entorno local.
  - No modificar decisiones anteriores sin identificar y justificar la necesidad.
  - No implementar código.
  - No crear archivos de implementación.
  - No instalar dependencias.
  - No modificar package.json.
  - No modificar los documentos existentes todavía.
  - No modificar las skills.
  - No ejecutar git add, commit, push ni merge.

  ## Formato

  Presentá el resultado con la siguiente estructura:

  1. Comparación entre validación manual y Zod.
  2. Alternativa recomendada y justificación.
  3. Flujo de validación por capas.
  4. Matriz de validaciones HTTP.
  5. Matriz de validaciones de entrada por endpoint.
  6. Matriz de reglas de negocio y componentes responsables.
  7. Diseño del manejo centralizado de errores.
  8. Catálogo completo de errores con ejemplos JSON.
  9. Matriz de casos de prueba.
  10. Decisiones pendientes, alternativas, inconsistencias y riesgos.

  Incluí un diagrama Mermaid que represente el flujo de validación y manejo de errores.

  Diferenciá los requisitos originales, las decisiones previamente aprobadas y las nuevas propuestas.

  Presentá el resultado únicamente en la conversación y esperá mi revisión y aprobación antes de actualizar docs/modulo2/api-pedidos.md y docs/modulo2/bitacora-m2.md.
  ~~~

- Verificaciones de la IA:
  - Antes de proponer, con scripts fuera del repositorio y el Express 5.3.0 instalado (body-parser 2.4.0, Node 22.15.0), con la configuración `express.json({ limit: '100kb' })`:
    - `application/json` con `charset=utf-8` o en mayúsculas se parsea; `charset=latin1` da `charset.unsupported` (415); `application/merge-patch+json`, `text/plain` y la falta de `Content-Type` dejan `req.body` como `undefined`.
    - `Content-Length: 0` produce `{}`; un cuerpo con solo espacios o mal formado da `entity.parse.failed` (400); con el modo estricto por defecto, los primitivos en el nivel superior dan `entity.parse.failed` y, en el caso de un string, el mensaje del error incluye el texto recibido; los arrays se aceptan.
    - Las claves duplicadas conservan el último valor; `__proto__` queda como propiedad propia; un cuerpo mayor al límite da `entity.too.large` (413); `Content-Encoding` desconocido da `encoding.unsupported` (415).
    - Una petición con `Content-Type` JSON y sin cuerpo deja `req.body` como `undefined`, y `req.is()` devuelve `null`.
    - En el enrutador: `OPTIONS` responde `200` en texto con `Allow`; los métodos no definidos llegan a `notFound`; se aceptan mayúsculas y barra final; `HEAD` funciona sobre GET; la query se ignora; una codificación porcentual inválida en `:id` produce un `URIError` con estado 400 cuyo mensaje incluye el valor recibido.
  - Después de la revisión, antes de documentar, con `express.json({ limit: '100kb', strict: false, inflate: false })`:
    - Los strings, números, booleanos, `null` y arrays en el nivel superior se entregan a los schemas; `{}` y `Content-Length: 0` producen `{}`; un cuerpo con solo espacios o mal formado sigue dando `entity.parse.failed`.
    - Un cuerpo de 102 400 bytes se acepta y uno de 102 401 da `entity.too.large`.
    - `gzip` da `encoding.unsupported` (415) e `identity` se acepta.
    - El parser acepta `charset=utf-16le`, `application/json;;` y `application/json; charset`, ignora `application/json x` y rechaza `charset=latin1`.
    - El `URIError` de decodificación de `:id` aparece también con métodos no definidos (`DELETE`) y antes de `requireJson`; un `URIError` nativo de `decodeURIComponent` no tiene la propiedad `status`.
    - `util.MIMEType` de Node acepta `application/json;;` y `charset` sin valor, y con `charset` repetido conserva el primero; rechaza `application/json x`, listas y valores vacíos.
  - Zod no está instalado: ningún comportamiento de Zod se verificó experimentalmente.
  - Los diagramas Mermaid no se validaron con una herramienta.

- Qué propuso la IA:
  - Comparación entre validación manual y Zod, con la recomendación de Zod 4 y un adaptador en `shared/validation.ts`, lo que cambia el comentario del árbol del Paso 3 («solo si el Paso 4 elige validación manual»).
  - Flujo de validación por capas, precedencia de errores y diagrama de flujo.
  - `requireJson` comparando solo el tipo de medio, obtenido dividiendo el encabezado por `;`, sin usar `req.is()`; parser con el modo estricto por defecto.
  - Matrices de validaciones HTTP y de entrada por endpoint, con UUID canónico normalizado a minúsculas, `trim`, rechazo de conversiones implícitas y `field: "body"`.
  - Matriz de reglas de negocio con un orden de evaluación para POST y PATCH.
  - Diseño del `AppError`, `errorStatus`, `requireJson`, `notFound` y `errorHandler`, con la clasificación de los errores del parser dentro del catálogo y la traducción de cualquier `URIError` con estado 400 a `VALIDATION_ERROR` en `id`.
  - Registro de los errores `500` con el código, el método, el patrón de ruta, `err.name` y las líneas del stack trace sin la primera.
  - Catálogo con mensajes en español y ejemplos JSON, y una matriz de casos de prueba unitarios, de integración HTTP y del adaptador en memoria.
  - Decisiones pendientes PD4-1 a PD4-12, inconsistencias y riesgos.

- Qué revisé:
  - Las decisiones PD4-1 a PD4-12.
  - La configuración del parser JSON y la separación entre sintaxis y estructura.
  - La comprobación del tipo de medio, el charset y la codificación de contenido.
  - El uso de Zod: schemas estrictos, conversiones, adaptador, mensajes y campos desconocidos.
  - Las responsabilidades del manejo centralizado de errores y su coherencia con los diagramas del Paso 3.
  - La identificación de los `URIError`.
  - El contenido de los registros de errores.
  - Los comportamientos adicionales de Express.
  - El orden de las reglas de negocio y la concurrencia en la creación.
  - La matriz de pruebas.

- Decisiones aprobadas:

  | Decisión | Resultado |
  |---|---|
  | Diseño general | Se aprueba el diseño de validaciones y manejo centralizado de errores, con las correcciones de la tabla siguiente. Se mantienen el modelo, los contratos, las reglas y la arquitectura aprobados. |
  | PD4-1 | Zod 4 como mecanismo de validación. La instalación queda para la implementación y requiere autorización explícita. |
  | PD4-2 | `shared/validation.ts` como adaptador entre Zod y `AppError`. |
  | PD4-3 | UUID con formato canónico hexadecimal, sin versión ni variante específicas, normalizado a minúsculas. |
  | PD4-4 | Longitud en puntos de código Unicode después del `trim`; rechazo de caracteres de control; sin normalización NFC. Documentar el mecanismo, porque las validaciones de longitud predeterminadas pueden usar unidades UTF-16. |
  | PD4-5 | `field: "body"` cuando el cuerpo no es un objeto o está ausente. |
  | PD4-6 | Clasificación de los errores del parser, con las correcciones HTTP. |
  | PD4-7 | Orden de evaluación de las reglas de negocio: `DUPLICATE_PRODUCT`, `COOPERATIVE_UNAVAILABLE`, `PRODUCT_UNAVAILABLE`, `PRODUCT_COOPERATIVE_MISMATCH`, `AMOUNT_OUT_OF_RANGE` y creación atómica. |
  | PD4-8 | Mensaje específico para los conflictos por modificaciones concurrentes. |
  | PD4-9 | Registros estructurados y seguros, con las restricciones de la tabla siguiente. |
  | PD4-10 | Mensajes predeterminados centralizados en `AppError.ts`. |
  | PD4-11 | Estados del pedido sin normalizar: deben coincidir exactamente con los cuatro reconocidos. |
  | PD4-12 | Los parámetros de query no utilizados se ignoran. |
  | Comportamientos de Express | Se aprueban y documentan: `HEAD` automático sin cuerpo, `OPTIONS` automático como excepción explícita al formato JSON, `404` para métodos no definidos sin cambiar el catálogo, rutas con mayúsculas y barra final, último valor de claves duplicadas como limitación del parser estándar y query ignorada. |

- Qué corregí y por qué:

  | Propuesta de la IA | Corrección | Motivo |
  |---|---|---|
  | `express.json({ limit: '100kb' })` con el modo estricto por defecto: los primitivos en el nivel superior daban `INVALID_JSON` y los arrays, `VALIDATION_ERROR`. | `express.json({ limit: '100kb', strict: false, inflate: false })`. JSON sintácticamente inválido: `400 INVALID_JSON`. JSON válido que no es objeto (strings, números, booleanos, `null` y arrays): `400 VALIDATION_ERROR` con `field: "body"`. Objeto vacío: detalles de los campos obligatorios. Cuerpo ausente con `Content-Type` válido: `400 VALIDATION_ERROR`. `Content-Type` ausente o no admitido: `415`. | El parser debe comprobar la sintaxis JSON y los schemas, la estructura de los datos. |
  | Cuerpos comprimidos admitidos con `gzip`, por la opción por defecto del parser. | No admitir cuerpos comprimidos en el MVP; las codificaciones de contenido no admitidas dan `415`. | Decisión de la revisión para el MVP. |
  | `requireJson` comparando el tipo de medio obtenido al dividir el encabezado por `;`, sin controlar el charset. | Admitir `application/json` con UTF-8, rechazar otros charsets y definir cómo comprobar el tipo de medio y sus parámetros sin depender solo de dividir por `;`. | Dividir el encabezado permite aceptar encabezados mal formados. |
  | Zod con objetos estrictos, sin detallar cómo tratar `__proto__` ni las claves desconocidas arbitrarias. | Verificar durante la implementación el tratamiento de propiedades desconocidas, incluida `__proto__`, sin asumir que Zod las rechaza; no copiar mensajes internos de Zod ni valores recibidos; usar mensajes controlados en español; documentar cómo representar las rutas de campos desconocidos sin exponer claves arbitrarias. | Las claves arbitrarias pueden contener datos sensibles, y Zod no está instalado ni verificado. |
  | `requireJson` y `notFound` delegando en el `errorHandler`, con la tabla de responsabilidades del Paso 3 que decía que respondían. | Ambos delegan sus errores al `errorHandler` y la tabla del Paso 3 se actualiza para coincidir con los diagramas. | Coherencia entre la tabla y los diagramas. |
  | Cualquier `URIError` con estado 400 traducido a `VALIDATION_ERROR` en `id`. | Limitar ese tratamiento a errores de decodificación de parámetros de ruta que puedan identificarse correctamente. | No clasificar indiscriminadamente cualquier `URIError` interno como un error del cliente. |
  | Errores de transporte traducidos a `400 INVALID_JSON`. | Documentar que no siempre es posible devolver una respuesta JSON si la conexión ya fue interrumpida. | Pedido en la revisión. |
  | Registro de los `500` con `err.name` y las líneas del stack trace sin la primera. | Registrar solo el código de error, el método HTTP y el patrón de ruta conocido, cuando esté disponible. No registrar mensajes de excepciones, stack traces, cuerpos, encabezados, query strings, URL completas ni datos personales. | Registrar líneas del stack trace no garantiza la ausencia de información sensible. |
  | Concurrencia entre la lectura del catálogo y la creación como riesgo aceptado para el proceso local. | Documentarla como limitación futura, a revisar al incorporar persistencia real y operaciones de modificación del catálogo. | Pedido en la revisión. |
  | Matriz de pruebas propuesta. | Mantenerla y agregar casos de primitivos en el nivel superior, charset distinto de UTF-8, cuerpos comprimidos, `Content-Type` mal formado, Unicode y caracteres de control, campos desconocidos potencialmente sensibles, `__proto__`, excepciones con mensajes de varias líneas con datos personales ficticios, concurrencia mediante PATCH por HTTP, `HEAD` y `OPTIONS`, y límites exactos del tamaño del cuerpo. Diferenciar las pruebas planificadas de las verificaciones ejecutadas. | Pedido en la revisión. |

  Se mantuvieron sin cambios: los 13 códigos del catálogo, `AppError` independiente de Express (y ahora también de Zod), `errorStatus.ts` como tabla exhaustiva, el tratamiento de `headersSent` y de los errores inesperados, las reglas de negocio, las transiciones, el cálculo con `BigInt`, el redondeo único, los precios históricos y la actualización condicional.

- Decisiones de detalle que tomó la IA al documentar (aprobadas en la aprobación final):
  - Gramática cerrada de `requireJson`: solo `application/json` y `application/json; charset=utf-8` (valor con o sin comillas, sin distinguir mayúsculas). Se rechazan `utf8`, los parámetros distintos de `charset`, el `charset` repetido y los parámetros vacíos. Se descartaron `util.MIMEType`, por permisivo, y el paquete `content-type`, que requeriría una dependencia directa.
  - Campos desconocidos: ruta completa solo para una lista cerrada de nombres del modelo y del contrato (que mantiene el ejemplo aprobado `lineas[1].precio`); cualquier otra clave, incluida `__proto__`, se informa en el objeto que la contiene con «Contiene campos no permitidos.».
  - Caracteres de control: categoría Unicode `Cc`, comprobada después del `trim`.
  - Mensajes nuevos de los detalles: «Debe ser un objeto JSON.», «No puede contener caracteres de control.», «Contiene campos no permitidos.» y «Valor inválido.» para cualquier problema sin mensaje controlado.
  - Identificación de la decodificación de `:id`: `URIError`, propiedad propia `status` igual a `400` y mensaje que empieza con `Failed to decode param`.
  - Patrón de ruta del registro: prefijo constante `/api/pedidos` seguido de `req.route.path`; si no hay ruta asociada, se omite.
  - `Content-Length: 0` se informa con los campos obligatorios faltantes, porque el parser lo entrega como `{}`; la petición sin cuerpo usa `field: "body"`.
  - Mensaje de `UNSUPPORTED_MEDIA_TYPE` ajustado a «El cuerpo debe enviarse como application/json en UTF-8 y sin compresión.».
  - Archivos de prueba agregados al árbol: `validation.test.ts`, `requireJson.test.ts` y `errorHandler.test.ts`. La prueba de PATCH concurrentes por HTTP inyecta los adaptadores en memoria.
  - Ajustes de coherencia en la sección 3 (convención de formato y de `details`, filas de `VALIDATION_ERROR` y `UNSUPPORTED_MEDIA_TYPE`, referencia al límite) y en la sección 4 (árbol, responsabilidades, cadena de procesamiento, ramas del parser en los diagramas de secuencia y estrategia de pruebas).

- Limitaciones y decisiones pendientes:
  - Instalación de Zod: requiere autorización explícita; sus comportamientos deben verificarse con pruebas antes de escribir los schemas.
  - Casos verificados con la configuración anterior del parser: deben confirmarse con `strict: false` e `inflate: false`.
  - Los errores `422` no indican qué línea o producto falló, porque `details` solo existe en `VALIDATION_ERROR`.
  - `OPTIONS` responde fuera del formato JSON; las claves duplicadas se aceptan sin aviso.
  - Una codificación inválida en `:id` responde `400` aunque el método no esté definido; su identificación depende del comportamiento interno del router de Express.
  - Los errores de transporte pueden quedar sin respuesta JSON.
  - Sin mensajes ni stack traces en los registros, el diagnóstico de un fallo requiere reproducirlo localmente.
  - Concurrencia entre la lectura del catálogo y la creación: limitación futura.
  - Control de acceso e idempotencia del POST: siguen pendientes.

- Aprobación final:
  - Se aprobaron el diseño del Paso 4, las correcciones aplicadas en `api-pedidos.md` y las ocho decisiones de detalle que tomó la IA al documentar:
    1. La gramática cerrada del `Content-Type`: `application/json` y `application/json; charset=utf-8`, sin distinguir mayúsculas y con el valor del charset entre comillas o sin ellas.
    2. Las rutas completas de las claves desconocidas solo para la lista cerrada de nombres conocidos; para cualquier otra clave, la ruta del objeto contenedor y el mensaje «Contiene campos no permitidos.».
    3. El rechazo de los caracteres de control de la categoría Unicode `Cc` después del `trim`.
    4. Los nuevos mensajes de validación y el mensaje actualizado de `UNSUPPORTED_MEDIA_TYPE`.
    5. El mecanismo para identificar los errores de decodificación de parámetros de ruta. Se pidió documentar explícitamente que depende del comportamiento interno del router de Express y que deberá verificarse mediante pruebas de regresión al actualizar la dependencia.
    6. El registro del patrón de ruta conocido, sin identificadores, parámetros ni URL completas; si no existe una ruta asociada, el campo se omite.
    7. La diferenciación entre cuerpo vacío y cuerpo ausente, con `400 VALIDATION_ERROR` en ambos casos.
    8. Los archivos de prueba `validation.test.ts`, `requireJson.test.ts` y `errorHandler.test.ts`, y el uso de los adaptadores en memoria para las pruebas de concurrencia mediante peticiones HTTP PATCH.
  - Cambios aplicados en `api-pedidos.md`:
    - En la sección 5 se explicitó que la identificación de los errores de decodificación depende del comportamiento interno del router de Express y debe verificarse con pruebas de regresión al actualizar la dependencia.
    - Se aclaró que el patrón de ruta registrado no incluye identificadores, valores de parámetros ni la URL completa.
    - Se agregaron a «Limitaciones y verificaciones pendientes» de la sección 5 las filas de implementación, almacenamiento y diagramas Mermaid, y se completaron las de Zod y control de acceso.
  - Estado documentado al cerrar el paso:
    - La matriz de 62 casos o grupos de pruebas es una planificación: ninguno está implementado ni ejecutado.
    - Zod 4 todavía no está instalado ni fue verificado experimentalmente.
    - Los diagramas Mermaid no se validaron con una herramienta.
    - El almacenamiento en memoria es provisional.
    - El control de acceso sigue pendiente y la API no está preparada para exposición pública.
    - La implementación corresponde a la siguiente actividad.

## Una decisión que tomó el equipo (y no la IA)

Una de las principales decisiones fue adoptar una arquitectura de monolito modular organizada por funcionalidades y capas, tomando como referencia mi experiencia previa en el desarrollo de Qatu.

Decidí reutilizar los patrones arquitectónicos de ese proyecto, adaptándolos a las necesidades y al alcance de Feria Andina, sin trasladar directamente su código, dependencias ni reglas de negocio.

La separación entre rutas, controladores, servicios y repositorios permite mantener responsabilidades claras, facilitar las pruebas y reducir el acoplamiento entre los componentes.

También se decidió mantener la lógica de negocio independiente de la tecnología de persistencia, utilizando inicialmente repositorios en memoria.

La IA colaboró en la definición y revisión de la estructura, pero la elección del enfoque arquitectónico surgió de mi experiencia previa y del análisis de las necesidades del proyecto.

## Qué skill usaría más y por qué

Utilizaría principalmente la skill `nuevo-endpoint`, debido a mi interés y experiencia en el desarrollo backend.

La creación de endpoints requiere mantener una estructura consistente, respetar los contratos de la API, validar las entradas, aplicar las reglas de negocio y verificar el comportamiento mediante pruebas.

Esta skill permite estandarizar ese proceso sin tener que repetir las mismas instrucciones en cada tarea.

Además, facilita el mantenimiento del código y permite que los integrantes del equipo trabajen siguiendo las mismas convenciones arquitectónicas y criterios de calidad.

Su principal beneficio no es únicamente acelerar el desarrollo, sino mantener la coherencia del proyecto a medida que incorpora nuevas funcionalidades.