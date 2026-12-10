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
- Qué revisé:
- Qué corregí y por qué:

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
