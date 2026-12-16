# Rediseño visual: "Procesos Actuales" y estilo común

Fecha: 2026-12-15 · Alcance: solo frontend (55826). Tamaño: cambio pequeño/mediano.

## Intención

Que la UI se vea profesional y moderna, con textos centrados, y que la pizarra muestre
cuándo empezó, cuándo terminó y cuánto duró cada proceso. Pedido del usuario:

1. Centrar los textos de la interfaz (títulos, encabezados y contenido).
2. Renombrar "Pizarra de Trabajo" a **"Procesos Actuales"**.
3. Mostrar inicio, término y duración de cada proceso.
4. Cambiar el botón "Finalizar" por **"Procesar"**.
5. Mejorar el diseño general.

**Fuera de alcance (después):** registros correctos y fallidos. Ese dato no existe en el backend
y requiere definir primero de dónde sale.

**Anti-objetivos:** repetir el estado en otra columna (por ejemplo, un "En curso" dentro de las fechas)
y usar nombres que se confundan con los estados (por ejemplo, "Ejecución").

## Enfoques considerados

Para las fechas:
- **A. Tres columnas (Inicio, Término, Duración).** Es directo y es como lo hacía 11919, pero son
  9 o 10 columnas, con scroll horizontal en notebooks.
- **B. Una columna que agrupa las tres (elegida).** La tabla queda en 7 columnas y se lee de un vistazo.
- **C. Filas que se expanden con el detalle.** Es limpio, pero oculta las fechas detrás de un clic.

Para el estilo, se compararon tres maquetas: Clásico refinado, **Tarjeta moderna con resumen (elegida)**
y Corporativo marcado.

## Decisiones del usuario

- La columna se titula **"Inicio / Término / Duración"**, en dos líneas.
- **Inicio = `createdAt`**, la fecha de creación: el proceso empieza cuando el usuario sube el archivo.
  `processDate` no se usa porque se guarda recién al entrar en Ejecución.
- **Término = `processEndDate`**, que el backend guarda al finalizar o cancelar.
- Si el proceso no ha terminado, se muestra `inicio → —`, sin duración ni texto de estado.
  El estado ya está en su propia columna.
- El estilo "Tarjeta moderna con resumen" se aplica a **todas** las pantallas.
- Se aceptan dos propuestas: arrastrar y soltar en Nuevo Procesamiento, y la misma columna de fechas en Buscar Procesos.

## Diseño

### Estilo común
- Fondo gris `#f2f3f4`. El contenido va en tarjetas blancas, con radio de 12px y sombra suave.
- Cada tarjeta tiene una cabecera con su título y una línea divisoria.
- **Título de página centrado**, con un subtítulo que muestra `organización · orquestación` (del `ContextService`).
- Tablas:
  - encabezado en mayúsculas pequeñas, gris, sobre fondo `#fafbfb`;
  - celdas centradas;
  - fila resaltada al pasar el mouse con un tono rojizo muy suave;
  - el nombre del archivo va en negrita.
- Botones:
  - la acción principal es roja rellena;
  - la secundaria (Regresar, Limpiar) es blanca con borde gris;
  - las acciones de fila (Salida, Ver Obs.) son de contorno rojo, y gris claro cuando están deshabilitadas.
- Se mantienen la paleta Equifax, Open Sans y las etiquetas de estado actuales.
- Los estilos compartidos (tarjeta, cabecera de página, tabla y botones) van como clases globales
  en `src/styles`, para no repetirlos en cada componente.

### Procesos Actuales (antes Pizarra de Trabajo)
- Se renombra en el título de la página, en el título de la ruta (pestaña del navegador) y en el menú.
- Botón principal **"+ Nuevo Procesamiento"**, centrado.
- **Resumen**: cuatro contadores (Total, En curso, Finalizados, Cancelados), con un borde superior
  del color de cada estado.
  - "En curso" suma Pendiente, Validación y Ejecución.
  - Se calculan en el front a partir de la lista ya cargada y se actualizan con la recarga de cada 15 s.
  - Un código de estado desconocido solo cuenta en el Total.
- Columnas de la tabla: No., Archivo, Registros, **Inicio / Término / Duración**, Estado,
  Archivo procesado, Observaciones.

### Columna Inicio / Término / Duración (compartida)
- Primera línea: `dd/MM/yyyy HH:mm → HH:mm`. Si el término cae otro día, se muestra la fecha completa en ambos lados.
- Segunda línea: `⏱ <duración>`, más pequeña y en gris.
- Formato de la duración:
  - `< 1 min`
  - `12 min`
  - `1 h 05 min`
  - `2 d 3 h`
- Sin término, se muestra `inicio → —` y no hay segunda línea.
- Se implementa como un pipe o componente reutilizable, con pruebas unitarias del formato.
- `BatchProcess` suma `processEndDate: string | null`, mapeado desde el DTO.

### Nuevo Procesamiento
- Tarjeta centrada (máx. ~560px) con:
  - una zona para **arrastrar y soltar** que incluye el botón "Seleccionar archivo";
  - una ficha del archivo elegido (nombre, tamaño, registros y botón para eliminar);
  - los requisitos actuales.
- El pie tiene "Regresar" (secundario) y **"Procesar"** (principal), que reemplaza a "Finalizar".
- El archivo soltado pasa por la misma validación que el elegido con el botón.
  La zona se deshabilita mientras se sube un archivo.

### Buscar Procesos
- Una tarjeta "Consulta de Archivos Procesados" con los filtros, y "Limpiar" y "Buscar" en el pie.
- Una tarjeta "Lista de Archivos Procesados" con los resultados.
  "Fecha del Procesamiento" se reemplaza por **Inicio / Término / Duración**.

### Otras piezas
- El diálogo de organización y orquestación y la página de error usan las mismas tarjetas,
  títulos centrados y botones.
- El header queda igual.

## Decisiones del implementador (marcadas como propias)
- Dentro de los campos de formulario, el texto queda alineado a la izquierda (convención de Material).
  Lo que se centra es el bloque de campos.
- Los contadores no son clicables. Filtrar la tabla al hacer clic en ellos queda para más adelante, si se pide.
- Se actualizan los tests existentes que buscan los textos "Finalizar", "Pizarra de Trabajo" y "Fecha del Procesamiento".
- Se actualizan `README.md`, `docs/PROJECT-CONTEXT.md` y `.github/copilot-instructions.md` donde mencionan esos nombres.

## Restricciones
- Angular 20 standalone, signals, OnPush, Angular Material y Bootstrap (solo grid y utilidades).
- Sin librerías nuevas: el arrastrar y soltar usa los eventos nativos `dragover` y `drop`.
- El usuario hace los commits: el implementador entrega la lista de archivos modificados.
