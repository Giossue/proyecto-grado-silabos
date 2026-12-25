---
paths:
  - "apps/web/src/app/(shell)/admin/plantilla-silabo/**"
  - "apps/web/src/lib/template*"
  - "apps/api/src/server/configuration/**"
---

# Constructor de la plantilla de sílabo

- **Genérico, no a la medida.** El administrador debe poder armar un sílabo completo desde cero solo con la interfaz: sin JSON, sin «Código», sin piezas hechas para la plantilla UEB actual. Pocas piezas genéricas que se combinan (secciones, preguntas con un solo menú de tipos, texto fijo con datos del sistema, tablas cuyas columnas son preguntas), no un formulario lleno de opciones especiales (tipo de celda, ancho en px, estilos por tabla). Un sílabo cambia con los años.
- Antes de añadir una opción al constructor, pregunta si es una pieza genérica reutilizable o un parche para un bloque concreto. Reutiliza los tipos de pregunta en las columnas de las tablas; la apariencia va en el diseño global del documento, no en cada tabla. Todo lo que ve el docente (títulos, nombres, metas, ayudas) sale del Formulario o de los datos del sistema; nada de textos o listas fijas en el código. Si dudas, propón el modelo genérico y pide visto bueno antes de seguir.
- **Formulario y Documento son procesos separados.** En «Formulario» se arma lo que responde el docente: secciones y preguntas con tipo, nombre, ayuda y si es obligatoria; cada respuesta queda como una variable, por eso el nombre es obligatorio. En «Documento» se construye la hoja como en Word (un .docx editado con ONLYOFFICE) y ahí se colocan las variables, las del sistema y las del formulario, con el botón «Variables» de la pestaña «Inicio» o escribiendo `{{` (pedido por el usuario, 2026-12-25). «Insertar › Texto de archivo» importa un Word de la computadora donde está el cursor (pedido por el usuario, 2026-12-25; antes se había quitado). La hoja empieza en blanco: nada de lo armado en el Formulario aparece solo en el Documento.
- En «Formulario» no pongas nada de cómo se ve la hoja (orientación, texto fijo, diseño, datos del sistema, estilos). Ante una opción nueva, pregunta si es una respuesta del docente (Formulario) o algo de la hoja (Documento).
- Son partes aisladas: tocar una no debe cambiar la otra. Compruébalo en el navegador.
- **Los cambios de la plantilla se hacen con el editor visual**, como los haría Administración. El JSON («Código», «Más › Editar JSON») es el último recurso; si algo no se puede hacer sin JSON, es un defecto del editor y se reporta o se arregla, no se esquiva. Antes de recomendar un cambio, comprueba en el navegador de Administración que el editor lo permite; al prometer un efecto en el formulario del docente, revísalo en «Ver como docente»; tras reanudar, comprueba que los sílabos conservan lo escrito.
