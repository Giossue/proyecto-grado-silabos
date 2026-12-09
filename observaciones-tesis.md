# Observaciones de la revisora a la tesis

Comentarios de Monica Bonilla al Word devuelto el 4 de diciembre de 2026 (79 en total). Se atienden uno por uno. Avance: 79 de 79.
Copia del Word con comentarios: `temp/tesis/observaciones/tesis-con-comentarios-2026-12-04.docx`.

## Decisiones

- [x] **Orden de revisión (C50, C65, C75):** cambiar el sistema: el docente envía → Coordinación revisa y firma → Biblioteca verifica y firma → el docente firma al final. Sistema hecho y probado (pruebas unitarias y de navegador). Tesis al día en todo el documento: capítulos I a 4.1 y Anexo E (actualizar-2026-12-04-t, -w y -x), y 4.2 a 4.4, con diagramas, pantallas, algoritmo y casos de prueba (-y, -z y -za); ya no quedan «Firmar y enviar a coordinación», «Volver directamente a Coordinación», «antes que la coordinación» ni «verificada por la biblioteca». Solo la Tabla 4 cuenta, como historia, que el orden se invirtió y se corrigió en la iteración 13. Los manuales los actualiza T6.
- [x] **Prueba con todos los docentes y encuesta de satisfacción (C6, C9, C53, C54, C55):** no hay tiempo para hacerla ahora. Se redacta así: la prueba con 3 docentes ya se hizo y la prueba con todos los docentes va en el piloto del periodo académico 2027 (C25). Riesgo: que la revisora la pida antes de aprobar.
- [x] **Citas APA (C12, C20, C31, C34, C35, C36):** se aplicó APA 7 investigada en fuentes de APA y guías universitarias (S9 «1»; actualizar-2026-12-05-a.py): las normas (leyes y reglamentos) se citan con el artículo, «(UEB, 2023, art. 3)», como en la guía APA 7 de la UTPL; los títulos de obras nombradas en el texto, en cursiva; las definiciones, parafraseadas; página solo donde se verificó (Yao et al., 2026, p. 4089). Las 51 referencias están citadas y cada cita tiene su referencia.
- [x] **Entrevistas no estructuradas y manuales (C79):** entrevistas: hecho, Anexo I con la guía de temas y la Tabla I1 (tema → requisito), sin respuestas inventadas, porque no hay registro (S9 «4»). Manuales: hecho, completos como anexos (S9 «3»; actualizar-2026-12-05-e.py): Anexo D con las 62 páginas del manual de usuario y Anexo F con las 82 del técnico, como imágenes de página completa de sus PDF finales.
- [x] **Capturas de 4.2.3.2 (C73, C74):** se quitaron de la tesis (el manual de usuario ya tiene 7 de las 8 pantallas; falta la del PDF con los sellos) y 4.2.3.2 tiene la especificación del diseño de la interfaz (Tabla 36), tomada del código.

## Comentarios

### Agradecimiento

- [x] **C1.** «Se recomienda redactar el apartado de agradecimiento utilizando un lenguaje formal, claro y concreto, expresando reconocimiento a las personas e instituciones que contribuyeron significativamente al desarrollo del trabajo de titulación. Se deberá priorizar el agradecimiento a la institución de educación superior, al tutor académico y a quienes brindaron apoyo técnico»
  - Marca: «primer»
  - Hecho. Un solo agradecimiento formal de los dos: UEB y facultad, Ing. Paul Guaranga, TIC (recomendaciones para la programación), coordinación y docentes, y una línea a las familias. Se quitó lo de padres y abuelita.

### INTRODUCCIÓN

- [x] **C2.** «La normativa citada no es la vigente, redacte de mejor manera , el tiempo de redacción es en pasado , utilice conectores que den sentido al tema tratado»
  - Marca: «web configurable para la gestión de los sílabos académicos de la Carrera de Software de la Universidad Estatal de Bolívar, con asistencia de…»
  - Hecho. Primer párrafo de la introducción en pasado y con conectores. El Reglamento de Régimen Académico se cita en su versión reformada vigente (CES, 2023; Registro Oficial 287, 11-IV-2023) en las 6 citas y en la bibliografía.
- [x] **C3.** «Especifique la fuente con el titulo de ese trabajo que mencionan»
  - Marca: «sílabos en la facultad dejó de utilizarse cuando cambió el formato del documento (Llumitaxi Chacha y Morocho Tualombo»
  - Hecho. Se nombra el trabajo en cursiva: «Reingeniería del sistema informático para el control de los sílabos en la Facultad de Ciencias Administrativas, Gestión Empresarial e Informática de la Universidad Estatal de Bolívar, año 2019» (Llumitaxi Chacha y Morocho Tualombo, 2019).
- [x] **C4.** «No se identifica claramente los roles y quienes usaran la aplicación mejore la redacción»
  - Marca: «desde el propio sistema, sin programar cada formato; el docente elabora el sílabo de cada paralelo, la biblioteca verifica la bibliografía»
  - Hecho. La introducción nombra los cuatro usuarios (administrador, coordinador de carrera, docente, bibliotecario) y qué hace cada uno, con el orden nuevo: Coordinación revisa primero, Biblioteca después y el docente firma al final.
- [x] **C5.** «Se denomina metodología de desarrollo»
  - Marca: «la metodología»
  - Hecho. «metodología de desarrollo ágil Extreme Programming (XP)» en la introducción y en 1.3 (en 1.3 también en pasado).
- [x] **C6.** «Al ser un producto la aplicación no se puede dejara un lado las pruebas de los usuarios»
  - Marca: «la medición de resultados queda prevista para una fase»
  - Hecho. La introducción dice que el sistema pasó por pruebas con usuarios (tres docentes, prueba de usabilidad) y que la prueba piloto con todos los docentes se hará en el periodo académico 2027, como ella sugiere en C25.
- [x] **C7.** «Quien es el administrador del diseño, se debe identificar claramente los beneficiarios y beneficios»
  - Marca: «de apoyo para el administrador en el diseño de la plantilla. Para ello se plantearon tres objetivos específicos: analizar el proceso actual …»
  - Hecho. La IA se describe como apoyo para el docente en la redacción del sílabo y para el administrador en el diseño de la plantilla (introducción, objetivo general, resumen y abstract). La introducción nombra a los beneficiarios directos (docentes, coordinación, biblioteca) y dice que la coordinación se beneficia de la IA de forma indirecta. El sistema no tiene asistente de IA para la coordinación (decisión del usuario: opción 1, escribir lo que hace el sistema).

### RESUMEN

- [x] **C8.** «El sistema brinda beneficios a los docentes y coordinador de carrera, mejore la redacción»
  - Marca: «apoyo al administrador en el diseño de la plantilla. El trabajo respondió a tres problemas:»
  - Hecho (actualizar-2026-12-04-g.py y actualizar-2026-12-05-g.py). La IA se describe como apoyo para el docente en la redacción del sílabo y para el administrador en el diseño de la plantilla (introducción, objetivo general, resumen y abstract), y la coordinación se beneficia de forma indirecta (decide qué documentos de la carrera consulta el asistente del docente). La introducción describe los beneficios por lo que el sistema permite, sin resultados que no se midieron, y 4.4.8 explica el papel de la coordinación: revisó el sistema como usuaria a inicios de noviembre de 2026, lo validó en las reuniones periódicas y participará en el piloto del periodo académico 2027. El sistema no tiene asistente de IA para la coordinación (decisión del usuario).
- [x] **C9.** «Se debe establecer que método de selección utilizaron para la selección de los usuarios, al ser en beneficio de la coordinación de carrera se debe considerar como usuario»
  - Marca: «probaron su usabilidad y sus observaciones mejoraron el sistema; el siguiente paso es medir sus resultados en un piloto.»
  - Hecho (actualizar-2026-12-04-h.py, -i.py y actualizar-2026-12-05-g.py). Resumen y 3.6: tres docentes seleccionados por su experiencia en la elaboración de sílabos (muestra no probabilística intencional); la coordinación validó el sistema en reuniones periódicas; el piloto con todos los docentes y la coordinación será en el periodo académico 2027. La coordinadora no participó en la prueba del 30 de noviembre, pero revisó el sistema como usuaria a inicios de noviembre de 2026 (4.4.8): en general lo consideró bien; pidió que el docente pudiera elegir entre opciones preparadas, también en las celdas de las tablas (atendido con los tipos de respuesta y el banco de opciones), y que los datos, como los de los docentes, se tomen de la base de datos de la universidad (fuera del alcance, 4.1.2.4; queda como trabajo futuro en la primera recomendación).

### ABSTRACT

- [x] **C10.** «Se modifica cuando cambie en español el resumen»
  - Marca: «Universidad Estatal de Bolívar, with artificial intelligence assistance to support the administrator in designing the template. The work add…»
  - Hecho. El abstract sigue al resumen: agile development methodology, IA para docente y administrador, docentes seleccionados por su experiencia, validación de la coordinación y piloto 2027.

### 1.2. Descripción del problema

- [x] **C11.** «Revisar vigencia de documentos»
  - Marca: «autónomo y aprendizaje práctico-experimental (Consejo de Educación Superior [CES], 2022).»
  - Hecho junto con C2: la cita pasa a (CES, 2023), la versión vigente.
- [x] **C12.** «Revisar las normas APA para reglamentos»
  - Marca: «y que cada carrera conserve un archivo de los sílabos de cada periodo académico (Universidad Estatal de Bolívar [UEB], 2023»
  - Hecho (actualizar-2026-12-05-a.py y -g.py). Las normas se citan con el artículo, «(Universidad Estatal de Bolívar [UEB], 2023, art. 3)» y «(UEB, 2023, arts. 5, 9 y 12)». Los títulos del Reglamento de Régimen Académico y del Reglamento para la Elaboración, Implementación, Seguimiento y Evaluación al Sílabo van en cursiva en el texto y en las tablas, como en sus referencias (los títulos de 2.4.5 y 2.4.6 y el índice quedan como títulos). El Reglamento del Sistema de Evaluación Estudiantil se cita «(UEB, 2021, art. 9)», con su referencia (Consejo Universitario, Sesión Ordinaria 012-2021, 12 de octubre de 2021; Repositorio Digital UEB).
- [x] **C13.** «Se tiene que citar el nombre del tema no solo los autores revisar normas APA»
  - Marca: «docentes indicó que elaborar un sílabo nuevo le tomaba más de 10 horas (Llumitaxi Chacha y Morocho Tualombo, 2019»
  - Hecho. Se nombra el trabajo en cursiva: «Reingeniería del sistema informático para el control de los sílabos en la Facultad de Ciencias Administrativas, Gestión Empresarial e Informática de la Universidad Estatal de Bolívar, año 2019» (Llumitaxi Chacha y Morocho Tualombo, 2019).
- [x] **C14.** «Indique los documentos con los que los docentes trabajan para la elaboración del silabo»
  - Marca: «distintos archivos»
  - Hecho. 1.2 nombra los documentos de la carrera: malla curricular, proyecto de carrera, guía de habilidades blandas, matriz de herramientas TIC, TAC, IA y bibliografía, y Reglamento del Sistema de Evaluación Estudiantil (sin la plantilla, por pedido del usuario).
- [x] **C15.** «Mejore la redacción dentro del sistema que ustedes proponen esto no cambia el docente registra su información personal»
  - Marca: «También vuelve a escribir en cada documento su formación y su experiencia, aunque rara vez varían»
  - Hecho. Decisión del usuario: el sistema ya no copia la formación entre sílabos (el docente la escribe en cada uno; cambio en teacherFields.ts, ayuda de la pantalla y docs/sistema.md, 3139 pruebas de la API pasan). Tesis: 1.2 dice «Además, el docente registra en cada sílabo su información personal, como su formación académica y su experiencia.» y 1.3 ya no lo cuenta como beneficio.
- [x] **C16.** «Mejore la redacción del proceso»
  - Marca: «y a repetir el proceso»
  - Hecho. 1.2 cuenta el proceso paso a paso: el docente entrega a la coordinación, que revisa y devuelve con observaciones; el docente corrige y reenvía; ya aprobado, la biblioteca verifica la bibliografía por separado.
- [x] **C17.** «No se encuentra establecida la trazabilidad de la información al realizar la revisión en la coordinación de carrera»
  - Marca: «Tampoco hay un seguimiento centralizado que indique si un sílabo está en elaboración, en revisión, en correcci»
  - Hecho. 1.2: «En el proceso actual, con documentos de Word, tampoco hay un seguimiento centralizado…, ni una trazabilidad de la revisión que realiza la coordinación de carrera: no queda registro de qué observaciones hizo, en qué fecha ni sobre qué versión del sílabo.»
- [x] **C18.** «No existen varias estructuras del sílabo es una sola que se establece ,, pero pudiendo en el tiempo actualizarse»
  - Marca: «Cuando circulan varios formatos, los»
  - Hecho. 1.2: una sola estructura de sílabo que se actualiza con el tiempo; con una plantilla anterior el sílabo puede quedar con un formato distinto al vigente; por eso importa la revisión de la coordinación.
- [x] **C19.** «No se menciona el usuario biblioteca de que manera se encuentra interactuando»
  - Marca: «una solución que centralice esa información, guíe la elaboración del sílabo con la estructura institucional vigente»
  - Hecho. 1.2 nombra a la biblioteca entre los afectados y en la solución: verifica y firma la bibliografía en el mismo flujo, después de la revisión de la coordinación.

### 1.3. Justificación

- [x] **C20.** «No se esta citando correctamente  /»
  - Marca: «(UEB, 2023).»
  - Hecho (actualizar-2026-12-05-a.py y -g.py). 1.3 nombra en cursiva el Reglamento para la Elaboración, Implementación, Seguimiento y Evaluación al Sílabo y lo cita con sus artículos: «(UEB, 2023, arts. 4, 12 y 14)».
- [x] **C21.** «Por parte del coordinador de carrera»
  - Marca: «registrarán una sola»
  - Hecho. 1.3: «el coordinador de carrera registra una sola vez los datos de la malla curricular y los sílabos los heredan».
- [x] **C22.** «Mejore la redacción : no hay información repetida dentro del sílabo»
  - Marca: «copiar información repetida; la coordinación de la carrera, q»
  - Hecho (actualizar-2026-12-04-s.py y actualizar-2026-12-05-g.py). Ya no se dice que haya información repetida dentro del sílabo: 1.2 quitó «campos que se repiten» y «contenido duplicado» (ahora «errores al copiar los datos de un documento a otro»), 3.1 dice «datos de la malla copiados a mano» y el resumen y el abstract, que los datos se copiaban a mano. 1.3: los docentes «ya no copian a mano los datos de la malla en cada sílabo».
- [x] **C23.** «Beneficiario indirectos son los estudiantes de la carrera siempre y cuando ellos tengan un acceso a consultar  los sílabos»
  - Marca: «beneficiarios indirectos son la Facultad de Ciencias Administrativas»
  - Hecho (actualizar-2026-12-04-s.py). 1.3: los beneficiarios indirectos son los estudiantes de la carrera, que consultan el sílabo aprobado y firmado en el PDF que les entrega el docente, y la facultad.
- [x] **C24.** «Esto no se puede colocar como experiencia previa para su desarrollo actual»
  - Marca: «facultad, el 100 % de los docentes encuestados manifestó su interés en un sistema que automatizara la»
  - Hecho (actualizar-2026-12-04-s.py). Se quitó de 1.3 la encuesta de 2019 como experiencia previa; queda solo el sistema de la Universidad Católica de Santa María (Meza Luque, 2022).
- [x] **C25.** «El sistema debe pasar por pruebas de los usuarios , y el piloto empezaría en el periodo académico 2027»
  - Marca: «alcance, el piloto se limita a la carrera de Software, donde las pruebas con docentes y coordinadores servirán para comprobar el sistema y c…»
  - Hecho (actualizar-2026-12-04-s.py). 1.3: el sistema pasó por una prueba de usabilidad con tres docentes y la prueba piloto con todos los docentes y la coordinación empezará en el periodo académico 2027.
- [x] **C26.** «Se debe establecer que son las herramientas informáticas alineadas al framework que trabaja Tics  /»
  - Marca: «PostgreSQL como base de datos y Next.js con React en la interfaz. Se despliega en contenedores sobre un servidor Linux y se utiliza desde el…»
  - Hecho (actualizar-2026-12-05-c.py y -g.py). 1.3 nombra en cursiva la Especificación del stack tecnológico para el desarrollo de sistemas informáticos internos de la Dirección de Tecnologías de la Información y Comunicación (DTIC) y la cita sin fecha, «(Universidad Estatal de Bolívar, Dirección de Tecnologías de la Información y Comunicación, s. f.)», igual que su referencia. Dice qué toma el sistema (NestJS con OpenAPI y Swagger, Prisma, Next.js, PostgreSQL 18, MinIO y un contenedor Docker por servicio) y en qué se aparta (Better Auth, con Keycloak como opción; firma .p12 dentro del sistema; diseño de la UEB sin el paquete UEB Design System; sin integración con SIANET). Se quitó la frase repetida del navegador y el agradecimiento dice «(DTIC)».
- [x] **C27.** «Metodología de desarrollo ágil»
  - Marca: «etodolog»
  - Hecho. «metodología de desarrollo ágil Extreme Programming (XP)» en la introducción y en 1.3 (en 1.3 también en pasado).

### 1.4.1. Objetivo general

- [x] **C28.** «El apoyo con la IA es para los coordinador y docentes revise la redacción»
  - Marca: «como herramienta de apoyo para el administrador en el diseño de la plantilla.»
  - Hecho (actualizar-2026-12-04-g.py y actualizar-2026-12-05-g.py). La IA se describe como apoyo para el docente en la redacción del sílabo y para el administrador en el diseño de la plantilla (introducción, objetivo general, resumen y abstract), y la coordinación se beneficia de forma indirecta (decide qué documentos de la carrera consulta el asistente del docente). La introducción describe los beneficios por lo que el sistema permite, sin resultados que no se midieron, y 4.4.8 explica el papel de la coordinación: revisó el sistema como usuaria a inicios de noviembre de 2026, lo validó en las reuniones periódicas y participará en el piloto del periodo académico 2027. El sistema no tiene asistente de IA para la coordinación (decisión del usuario).
- [x] **C29.** «(sin texto)»
  - Marca: «como herramienta de apoyo para el administrador en el diseño de la plantilla.»
  - Hecho (actualizar-2026-12-04-g.py y actualizar-2026-12-05-g.py). La IA se describe como apoyo para el docente en la redacción del sílabo y para el administrador en el diseño de la plantilla (introducción, objetivo general, resumen y abstract), y la coordinación se beneficia de forma indirecta (decide qué documentos de la carrera consulta el asistente del docente). La introducción describe los beneficios por lo que el sistema permite, sin resultados que no se midieron, y 4.4.8 explica el papel de la coordinación: revisó el sistema como usuaria a inicios de noviembre de 2026, lo validó en las reuniones periódicas y participará en el piloto del periodo académico 2027. El sistema no tiene asistente de IA para la coordinación (decisión del usuario).

### 2.1. Antecedentes

- [x] **C30.** «Mejore la redacción , son trabajos de desarrollo o de investigaciones relacionadas al tema propuesto»
  - Marca: «seleccionaron tres antecedentes nacionales»
  - Hecho (actualizar-2026-12-04-t.py). 2.1: «se revisaron trabajos de desarrollo e investigaciones relacionados con la gestión y el seguimiento del sílabo», presentados desde lo internacional hasta lo local.

### 2.1.1. Antecedentes nacionales

- [x] **C31.** «Revisar normas APA para las citas»
  - Marca: «2019), en la Universidad Estatal de Bolívar, desarrollaron el trabajo Reingeniería del sistema informático para el control de los sílabos en…»
  - Hecho (actualizar-2026-12-05-a.py). Los títulos de los cuatro antecedentes van en cursiva en el texto (APA 7: obras independientes en cursiva), igual que en la introducción y en 1.2.

### 2.1.2. Antecedente internacional

- [x] **C32.** «Revisar la estructuar del formato del trabajo de titulación: solo existe antecedentes y en el desarrollo de este punto se establece desde lo macro, meso y micro (internacional, regional y nacional )»
  - Marca: «Antecedente internacional»
  - Hecho (actualizar-2026-12-04-t.py y actualizar-2026-12-05-i.py). 2.1 sin subtítulos, de lo macro a lo micro: internacional (Yao et al., 2026, Arizona State University, Estados Unidos: un sistema de varios agentes de IA que genera el sílabo y los materiales del curso, ya en la bibliografía), regional (Meza Luque, 2022, Perú) y nacional (dos trabajos de la UNL y uno de la UEB). La Tabla 1 sigue el mismo orden y su columna «Ámbito» dice Internacional, Regional y Nacional; 2.3.6 remite a 2.1.

### 2.1.3. Comparación de los antecedentes y aporte del proyecto

- [x] **C33.** «Esta información ya se cito antes , revisar»
  - Marca: «Llumitaxi Chacha y Morocho Tualombo, 2019), lo que muestra el riesgo de fijar la estructura del documento en el código. El módulo de Alarcón…»
  - Hecho (actualizar-2026-12-04-t.py). Los dos párrafos de cierre de 2.1 se unieron en uno que remite a la Tabla 1 sin volver a citar cada antecedente; el aporte nombra el flujo nuevo (coordinación, biblioteca y firma final del docente).
- [x] **C34.** «No hay cita en formato APA»
  - Marca: «et al. (2026).»
  - Hecho (actualizar-2026-12-05-a.py). «como recomiendan Yao et al. (2026)» pasó a cita parentética con página: «…antes de llegar a los estudiantes (Yao et al., 2026, p. 4089)». La referencia coincide con el artículo (EACL 2026, pp. 4087–4109, DOI verificado en Crossref); et al. es correcto en APA 7 desde la primera cita con tres o más autores.

### 2.2.1. Ingeniería de software

- [x] **C35.** «No se encuentran normas apa en las citas»
  - Marca: «2011) define la ingeniería de software como una disciplina de la ingeniería que se ocupa de todos los aspectos de la producción de software,…»
  - Hecho (actualizar-2026-12-05-a.py). Las definiciones de Sommerville (2011) y Pressman (2010) se reescribieron como paráfrasis propias (antes copiaban casi literal la definición del libro sin comillas ni página). Sin número de página: no se pudo verificar en los libros y APA 7 no lo exige en la paráfrasis.

### 2.3.8. Pruebas de software

- [x] **C36.** «LAS CITAS NO TIENEN NORMAS APA , FALTA DEFINICIONES RELACIONADAS A LA VARIABLE DE la aplicación»
  - Marca: «Sommerville (2011),»
  - Hecho (actualizar-2026-12-05-a.py). 2.3.8 parafrasea a Sommerville (2011) y agrega un párrafo que define los tipos de prueba aplicados al sistema: de unidad, de componentes, del sistema (de extremo a extremo), de rendimiento, de aceptación, auditorías de accesibilidad (WCAG 2.1) y escaneos de seguridad (OWASP ZAP), con sus citas.

### 2.4. Legal

- [x] **C37.** «Revisar la redacción»
  - Marca: «sistema»
  - Hecho (actualizar-2026-12-04-t.py). 2.4: «El marco legal del proyecto comprende las siguientes normas, ordenadas según su jerarquía, que regulan…»; ya no dice cómo las cumple el sistema.

### 2.4.1. Constitución de la República del Ecuador

- [x] **C38.** «EN EL MARCO LEGAL NO HACE FALTA QUE INDIQUE COMO LO UTILIZA EN SU APLICACIÓN , solo se debe establecer la normativa que se esta usando para la seguridad de la información»
  - Marca: «personales»
  - Hecho (actualizar-2026-12-04-t.py y actualizar-2026-12-05-b.py). 2.4 solo enuncia las normas. Salió 2.4.4 (Ley Orgánica de Gestión de la Identidad y Datos Civiles, que no trata de la seguridad de la información), con su entrada del índice y su referencia; 2.4.5 a 2.4.7 pasaron a 2.4.4 a 2.4.6.

### 3.1. Tipo de investigación

- [x] **C39.** «Basados en documentos académicos de la institución»
  - Marca: «con»
  - Hecho (actualizar-2026-12-04-v.py). 3.1: los sílabos, «basados en documentos académicos de la institución, como la malla curricular, el proyecto de carrera y los reglamentos», se realizaban con archivos dispersos.

### 3.2. Enfoque de investigación

- [x] **C40.** «Se debe considerar l cantidad de sílabos, docentes»
  - Marca: «correspondió a la verificación del»
  - Hecho (actualizar-2026-12-05-f.py). En 3.2 el componente cuantitativo considera el volumen del proceso: en el periodo académico ordinario agosto–diciembre 2026 (PAO II), según el horario de exámenes del segundo parcial, la carrera tuvo 25 docentes a cargo de 53 sílabos, uno por asignatura y paralelo (Universidad Estatal de Bolívar, Carrera de Software, 2026); la prueba de rendimiento simuló más del doble (60 docentes y 129 sílabos). Referencia nueva como documento interno no publicado, en orden alfabético.

### 3.3. Diseño de investigación

- [x] **C41.** «Sugiero se elimine este item por que su trabajo no es de tipo de investigación»
  - Marca: «desarrolló en tres etapas: la identificación de la necesidad, el desarrollo de la solución y la evaluación de su funcionamiento»
  - Hecho (actualizar-2026-12-04-u.py). Se quitó 3.3 «Diseño de investigación»; 3.4 a 3.8 pasan a 3.3 a 3.7 (con 3.4.x en lugar de 3.5.x) en los títulos, en el índice y en las referencias del texto («sección 3.4», «apartado 3.4.1.5», «apartado 3.4.3»). Las páginas del índice se actualizan con el PDF final.

### 3.5.1. Motivación y comparación de alternativas metodológica

- [x] **C42.** «Se debe establecer la forma en la que se determinó la metodología de desarrollo»
  - Marca: «metodología ágil Extreme»
  - Hecho (actualizar-2026-12-04-v.py). 3.4.1: la metodología se determinó en dos pasos: se eligió XP al inicio por las características del sistema y de los enfoques, y después se comprobó con la comparación multicriterio entre XP, Scrum y Kanban (3.4.1.1 a 3.4.1.5).

### 3.5.1.1. Alcance y procedimiento de comparación

- [x] **C43.** «Reorganice la información»
  - Marca: «usó un modelo de decisión multicriterio basado en SMARTS (Edwards y Barron, 1994). En este modelo, cada alternativa»
  - Hecho (actualizar-2026-12-04-v.py). 3.4.1.1 reordenado: primero las tres alternativas y el modelo SMARTS, después las condiciones comunes (mismo nivel de pruebas y documentación).

### 3.5.1.5. Resultados de la evaluación

- [x] **C44.** «Una vez establecida la tabla comparativa , se debe indicar por que se selecciono la metodología , no hace falta que redunde , por que la tabla ya expresa los valores»
  - Marca: «cambio debe esperar al siguiente sprint.C2. Kanban = 85 (estimado): apenas»
  - Hecho (actualizar-2026-12-04-v.py). 3.4.1.5: se quitaron los párrafos C1–C5 que repetían los valores de la Tabla 3; queda el índice, «Se seleccionó XP por tres razones» y el análisis de sensibilidad (se conservan las 10 a 20 horas que cita el Anexo B).

### 3.5.2.4. Fases de cada iteración

- [x] **C45.** «Alinear el texto»
  - Marca: «aprobación»
  - Hecho (actualizar-2026-12-04-v.py). Las listas numeradas (82 párrafos, hasta antes de las conclusiones) tienen sangría francesa: la segunda línea queda alineada con el texto y no con el margen.

### 3.5.3. Aplicación de las iteraciones en el proyecto

- [x] **C46.** «Numere la iteración»
  - Marca: «Iteración»
  - Hecho (actualizar-2026-12-04-v.py). Tabla 4: iteraciones numeradas del 1 al 13.
- [x] **C47.** «A que se refiere con las pausas»
  - Marca: «pausas»
  - Hecho (actualizar-2026-12-04-v.py). Tabla 4, iteración 3: «pausas del proceso (Administración lo detiene, por ejemplo, para cambiar la plantilla; mientras dura, los sílabos quedan solo para lectura y las revisiones se retoman al reanudarlo)».
- [x] **C48.** «El sílabo esta asociado a una Asignatura y paralelo»
  - Marca: «paralelo»
  - Hecho (actualizar-2026-12-04-v.py). Tabla 4: «generación de un sílabo por asignatura y paralelo» y «se crea un sílabo por cada asignatura y paralelo con docente».
- [x] **C49.** «Recuerde que el uso de IA como apoyo para el docente no se encuentra considerada»
  - Marca: «metodología»
  - Hecho (actualizar-2026-12-04-v.py). Tabla 4: nueva iteración 12 «Asistente de IA del docente» (odd/tasks/ia-docente.md); HU-18 se enlaza a ella en el script w.
- [x] **C50.** «En el proceso establecido se define que primero la coordinación de carrera realiza la revisión y posterior envió a biblioteca para su firma»
  - Marca: «Biblioteca verifica antes de la aprobación final de Coordinación»
  - Hecho (actualizar-2026-12-04-v.py). Tabla 4: nueva iteración 13 «Orden de revisión institucional» (coordinación, biblioteca y firma final del docente); la 7 y la 11 dicen que el orden invertido se corrigió en la 13; el párrafo siguiente lo explica.

### 3.6. Técnicas e Instrumentos de Recopilación de Datos

- [x] **C51.** «Las conversaciones para la redacción del documento se denominan entrevistas»
  - Marca: «conversaciones c»
  - Hecho (actualizar-2026-12-04-v.py, -t.py y actualizar-2026-12-05-d.py). «Entrevistas no estructuradas» en 2.2.2, 3.2, 3.5, Tabla 5 y 3.6; la Tabla 5 y 3.5 remiten al Anexo I (guía de entrevistas). Se conservó el agregado de la revisora en la Tabla 5 («Proyecto de carrera», «Malla curricular»).
- [x] **C52.** «Funcionalidades»
  - Marca: «tareas»
  - Hecho (actualizar-2026-12-04-v.py). Tabla 5: «Recorrido de las funcionalidades del sistema y, en el piloto, encuesta de satisfacción».
- [x] **C53.** «Las encuestas deberían aplicarse para medir el grado de satisfacción d ellos usuarios»
  - Marca: «encuestas.»
  - Hecho (actualizar-2026-12-04-v.py y actualizar-2026-12-05-h.py). La encuesta de satisfacción se aplicará en la prueba piloto del periodo académico 2027, con todos los docentes y la coordinación. Su instrumento, el cuestionario SUS de Brooke (1996), está en el Anexo C (Tabla C1: las diez afirmaciones traducidas y la regla de puntuación), que dice que todavía no se aplicó; 3.5, la Tabla 5 y 3.7 remiten a él.

### 3.7. Población y muestra

- [x] **C54.** «Establezca el universo es decir el total de docentes de la carrera a los que se debe capacitar en la aplicación y medir la usabilidad»
  - Marca: «disponibles»
  - Hecho (actualizar-2026-12-05-f.py). 3.6 establece el universo con la misma fuente: 25 docentes, 11 paralelos de primero a octavo ciclo (primero, segundo y tercero con A y B) y 53 sílabos; esos 25 docentes y la coordinación son a quienes se debe capacitar y en quienes se medirá la usabilidad. Se mantienen la prueba con tres docentes (muestra no probabilística intencional) y el piloto con todos en el periodo académico 2027 (S7d).

### 3.8. Procedimiento de validación del sistema

- [x] **C55.** «Debe ser a la totalidad de los docentes»
  - Marca: «docentes»
  - Hecho (actualizar-2026-12-04-v.py, actualizar-2026-12-05-g.py y -h.py). 3.7: la prueba de usabilidad con la totalidad de los docentes y la coordinación, con tareas medidas y la encuesta de satisfacción (cuestionario SUS del Anexo C), se realizará en el piloto del periodo académico 2027. 3.6: el universo son los 25 docentes y la coordinación; con el personal de biblioteca, son los usuarios a capacitar.

### 4.1.1.1. Introducción

- [x] **C56.** «Mejore la redacción»
  - Marca: «actual»
  - Hecho (actualizar-2026-12-04-w.py). 4.1.1.1: «Parte del diagnóstico de la situación actual de la Carrera de Software, donde los sílabos se elaboran…» (sin «actual: actualmente»).
- [x] **C57.** «Párrafo modificado»
  - Marca: «al»
  - Hecho (actualizar-2026-12-04-w.py). Se aplicó el párrafo que modificó la revisora, corrigiendo solo erratas: «No queda registro de trazabilidad de quién pidió cada uno de los cambios…» y «En algunos casos, los sílabos pueden terminar con un formato distinto al institucional por actualizaciones en el formato, por lo que es importante la revisión que realiza la coordinación de carrera».

### 4.1.1.3. Definiciones, Acrónimos y Abreviaturas

- [x] **C58.** «Incluya la definición de asignatura , estado , validación»
  - Marca: «ralelo»
  - Hecho (actualizar-2026-12-04-w.py). Tabla 6: nuevos términos «Estado del sílabo» (Sin iniciar, Borrador, En revisión con sus tres etapas, Corrección solicitada, Aprobado) y «Asignatura»; «Validación determinística» pasa a «Validación» con los errores que revisa.

### 4.1.3.1. Requerimientos funcionales

- [x] **C59.** «El sistema debe permitir al docente duplicar el sílabo y solo cambiar de paralelo cuando se dicta clases de la misma materia.»
  - Marca: «suyo»
  - Hecho (actualizar-2026-12-04-w.py). RF-13: «Cuando dicta la misma asignatura en varios paralelos, debe poder duplicar el sílabo de uno de ellos en otro con «Copiar desde paralelo», siempre que el sílabo de destino aún no se haya enviado; cada paralelo se envía y se firma por separado» (draftStart.ts y TeacherSyllabusDetailPage.tsx).

### 4.1.3.2. Historias de usuario

- [x] **C60.** «Explique bien este requisito»
  - Marca: «aprobación»
  - Hecho (actualizar-2026-12-04-w.py). HU-12 (Tabla 11 y ficha) y RF-14 explican qué comprueba la validación antes del envío.
- [x] **C61.** «Identifique a donde pasa la revisión»
  - Marca: «Media»
  - Hecho (actualizar-2026-12-04-w.py). HU-13: el sílabo se envía a la coordinación, lo revisan la coordinación y después la biblioteca y el docente lo firma al final; ficha y criterios con el mismo orden.
- [x] **C62.** «Revise la redacción , no se entiende»
  - Marca: «con mi firma o solicitar corrección, comparar revisiones y reiniciar un sílabo aprobado,»
  - Hecho (actualizar-2026-12-04-w.py). HU-15 reescrita: «quiero revisar el sílabo que envía el docente, comparar sus revisiones, aprobarlo con mi firma o solicitar su corrección y, si un sílabo aprobado debe hacerse de nuevo, reiniciarlo…».
- [x] **C63.** «Mejore la redacción»
  - Marca: «asistente»
  - Hecho (actualizar-2026-12-04-w.py). HU-18: «quiero que un asistente de inteligencia artificial (IA) me proponga textos para los campos de mi sílabo y decidir cuáles uso» (edición de la revisora); enlazada a la iteración 12.
- [x] **C64.** «Se debe identificar los errores que usted menciona cua»
  - Marca: «antes»
  - Hecho (actualizar-2026-12-04-w.py). Ficha HU-12: «Faltan N cosas por completar» y los errores: campos y respuestas obligatorios vacíos, unidades sin nombre, sin resultado de aprendizaje o sin semanas, horas que no suman las de la asignatura y libros sin título (ruleCatalog.json y plantilla oficial).
- [x] **C65.** «Revise el proceso debe ser después que la coordinación revisa por el tema de firmas»
  - Marca: «coordinación»
  - Hecho (actualizar-2026-12-04-w.py). HU-14, su ficha, RF-10, Tablas 8 y 9: la biblioteca verifica y firma la bibliografía de los sílabos que aprobó la coordinación; luego firma el docente. También el alcance, RF-16, RF-19, RF-20 y el RNF de trazabilidad.
- [x] **C66.** «A que se refiere el tema de reinicio aclare»
  - Marca: «un»
  - Hecho (actualizar-2026-12-04-w.py). Ficha HU-15: «Reiniciar un sílabo aprobado significa borrarlo, con lo que escribió el docente, sus revisiones, firmas y PDF, y crear uno nuevo en «Sin iniciar» para el mismo paralelo…; solo con el proceso de sílabos abierto».
- [x] **C67.** «Cuando firma el docente aclare»
  - Marca: «final»
  - Hecho (actualizar-2026-12-04-w.py). Ficha HU-16: el docente firma al final, después de la aprobación de la coordinación y la firma de la biblioteca: recibe «Sílabo pendiente de firma», pulsa «Firmar y finalizar» y firma con su certificado; ahí pasa a «Aprobado» y se genera el PDF.

### 4.2.2.1. Diagrama de Caso de Uso

- [x] **C68.** «Represente de mejor manera el caso de uso donde se identifique las funcionalidades de cada usuario»
  - Marca: «: acceso y administración»
  - Hecho (actualizar-2026-12-04-y.py y actualizar-2026-12-05-h.py y -j.py). Un diagrama de casos de uso por usuario (Figuras 5 a 8), con los códigos y nombres de la Tabla 34. El asistente de plantilla es ahora el caso CU-19 «Usar el asistente de plantilla» (Figura 5, Tabla 34 y Tabla E19 del Anexo E; 19 casos de uso), y la Figura 7 va en una página horizontal, más grande.

### 4.2.2.6. Diagrama Entidad Relación

- [x] **C69.** «En esta representación se debería visualizar el esquema de las facultades, carreras, mallas»
  - Marca: «facultades»
  - Hecho (actualizar-2026-12-04-y.py). La Figura 22 muestra facultades, carreras, mallas, asignaturas y paralelos con sus requisitos, junto con los usuarios, la plantilla y el proceso de sílabos.
- [x] **C70.** «Represente de mejor manera el diagrama máximo en dos graficas  para entender la organización de la base»
  - Marca: «del»
  - Hecho (actualizar-2026-12-04-y.py y -zc.py). El modelo entidad-relación va en dos gráficas (Figuras 22 y 23; 37 tablas y 64 relaciones), cada una en su página horizontal al mayor tamaño que cabe con su título y nota (19,4 × 11,3 cm y 23,7 × 7,4 cm). Se quitaron las 26 figuras anteriores (modelo completo y 25 partes); las figuras siguientes bajan 24 números.
- [x] **C71.** «De lo que se pudo observar en la aplicación no se realiza una carga previa de requitos  o prerequissitos revisar»
  - Marca: «requisitos de asignatura y paralelos»
  - Hecho (actualizar-2026-12-04-y.py). 4.2.2.6 explica que los prerrequisitos (requisitos_asignatura, de un ciclo anterior) se cargan al importar la malla desde Excel, en la columna «Prerrequisitos (códigos)», o en el editor de la malla, al unir dos asignaturas y pulsar «Guardar cambios». Conviene mostrárselo a la revisora en la pantalla de la malla.
- [x] **C72.** «Organice las graficas , para entender la información»
  - Marca: «relación: campos de la plantilla»
  - Hecho (actualizar-2026-12-04-y.py). Las dos gráficas separan la estructura (Figura 22) de lo que pasa con cada sílabo (Figura 23); las tablas que vienen de la otra gráfica van con borde punteado y los atributos quedan en el diagrama de clases (Figuras 9 a 15).

### 4.2.3.2. Interfaz de Pantallas

- [x] **C73.** «Se debe establecer colores, iconos, imágenes , tipografia, botones especificaciones generales del diseño de la interfaz»
  - Marca: «Pantallas»
  - Hecho (actualizar-2026-12-04-z.py). Nueva Tabla 36 «Especificaciones generales del diseño de la interfaz»: colores (en hexadecimal), tipografía, iconos, imágenes, botones, estados, componentes, accesibilidad y diseño adaptable, tomados del código (globals.css, button.tsx, badge.tsx, SyllabusStateBadge.tsx, AccessibilityToolbar.tsx y los logos de apps/web/public). Las tablas siguientes suben un número.
- [x] **C74.** «Todas estas imágenes deben ir en el manual de usuario, no en esta sección»
  - Marca: «Pantalla «Periodos académicos» del administrador, con los indicadores y el botón flotante con la lista de pasos»
  - Hecho (actualizar-2026-12-04-z.py). Se quitaron las 8 capturas de 4.2.3.2 (ninguna otra sección las nombraba) y una frase remite al manual de usuario (Anexo D); las figuras siguientes bajan 8 números. El manual de usuario tiene 7 de esas 8 pantallas; le falta la del PDF aprobado con los sellos de las tres firmas.

### 4.3.3.1. Elaboración del sílabo

- [x] **C75.** «Recuerde cotejar el flujo con el proceso para las firmas  vy validación»
  - Marca: «flujo del envío como revisión in»
  - Hecho (actualizar-2026-12-04-y.py y -za.py). La Figura 26 (antes 58), «Diagrama de flujo del envío, la revisión y las firmas del sílabo», sigue el proceso completo; 4.3.3.1 cuenta el envío, la revisión de la coordinación, la firma de la biblioteca, el reenvío que empieza en la coordinación y la firma final del docente, sin «Volver directamente a Coordinación» ni las semanas del período. Las Figuras 16, 17, 19, 20, 21, 24 y 25 también tienen el orden nuevo.

### CONCLUSIONES

- [x] **C76.** «Mejore la redacción d elas conclusiones, son del trabajo desarrollado y responden a los objetivos planteadas, no se realiza comparaciones con otros temas desarrollados»
  - Marca: «centraliza en una sola plataforma la elaboración, la revisión y la aprobación de los sílabos de la carrera de Software, con lo que se cumple…»
  - Hecho (actualizar-2026-12-04-zb.py). Cuatro conclusiones en pasado, una del objetivo general y una por cada objetivo específico, solo del trabajo realizado; se quitó la comparación con el sistema anterior de la facultad.
- [x] **C77.** «Deben ir a corde a los objetivos revise»
  - Marca: «de inteligencia artificial (IA) es opcional y no depende de un proveedor concreto: el sistema funciona por completo con la IA desactivada o …»
  - Hecho (actualizar-2026-12-04-zb.py). Cada conclusión responde a su objetivo (general, primero, segundo y tercero), con lo que ese objetivo pide, y dice que se cumplió.

### RECOMENDACIONES

- [x] **C78.** «No lleva numeración y deben ir en correspondencia de las conclusiones, no se puede colocar como recomendación para medir la usabilidad , o hacer alguna prueba que es parte de sus sistema»
  - Marca: «cabo la prueba piloto con docentes, coordinación y biblioteca, para medir la usabilidad con la escala SUS y los indicadores de éxito: el núm…»
  - Hecho (actualizar-2026-12-04-zb.py). Cuatro recomendaciones sin numeración, una por conclusión y en el mismo orden: extender el sistema a otras carreras; revisar cada periodo el proceso y la normativa y ajustar la plantilla; configurar las entidades certificadoras y la política de la IA antes de la puesta en marcha; capacitar y mantener los manuales al día. Salieron el piloto para medir la usabilidad, las pruebas de rendimiento y de penetración y la de mantener las pruebas; 4.4.7 y 4.4.9 ya no las mandan a las recomendaciones.

### Anexo F. Manual técnico

- [x] **C79.** «Falta manual de usuario  y técnico , además no se presenta la entrevisats no estructuradas que usted usaron para levantar los requisitos»
  - Marca: «Manual técnico»
  - Hecho. Entrevistas (actualizar-2026-12-05-d.py, -h.py y -k.py): el Anexo I dice el periodo (agosto a noviembre de 2026) y los roles que participaron (coordinación de carrera y docentes), presenta la guía de temas y, en la Tabla I1, la necesidad que surgió de cada tema (de los problemas de la sección 1.2) y sus requisitos; dice que no se grabaron ni se levantaron actas. Manuales (actualizar-2026-12-05-e.py): completos como Anexos D (62 páginas) y F (82 páginas); las páginas 31 a 33 del técnico se reemplazaron por la versión que dice que la formación del docente no se copia (-j.py).

## Dudas para el final

Lo que no se puede resolver sin el usuario o la revisora.

- **Citas APA (C12, C20, C31, C34, C35, C36):** decidido y hecho (S9 «1»): APA 7 con el artículo como localizador en leyes y reglamentos, títulos de obras en cursiva y paráfrasis propias. Queda opcional: si se tienen los libros de Sommerville (2011) y Pressman (2010), agregar la página de sus definiciones en 2.2.1 y 2.3.8 (APA no la exige en la paráfrasis y no se pudo verificar).
- **Manuales dentro de la tesis (C79):** decidido y hecho (S9 «3»): el manual de usuario y el técnico van completos como Anexos D y F, como en las tesis de ejemplo (actualizar-2026-12-05-e.py).
- **Tema oscuro (RNF-10, RI-02):** decidido y hecho: el tema oscuro volvió al sistema (commit 8b5226e) y está en los dos manuales.
- **Cifras de pruebas (Tabla 45, resumen y conclusiones):** decidido y hecho (S9 «8»): medidas de nuevo el 5 de diciembre (Vitest 5097: API 3140, web 1740, shared 217; E2E 85) y actualizadas en toda la tesis, con la Tabla 46 por módulo (actualizar-2026-12-05-f.py).
- **Captura del PDF aprobado con los tres sellos:** decidido y hecho: Figura 27 del manual de usuario.
- **LOES con su última reforma (repaso final, 2026-12-05):** sin cambiar. La tesis cita la ley de 2010 (Registro Oficial Suplemento 298, 12-X-2010). En la web se confirmó una reforma de 2026 (Ley Orgánica Reformatoria de diversos cuerpos legales para el fortalecimiento de la educación ambiental para el desarrollo sostenible, R.O. 375, Tercer Suplemento, 23-IX-2026, que agrega el artículo 124.1; lista de leyes aprobadas de la Asamblea Nacional), pero no se pudo confirmar en un texto oficial consolidado que sea la última (copias universitarias dan otras fechas: 14-V-2025, 9-IV-2026). Falta el texto consolidado vigente (por ejemplo, de Lexis o FielWeb por la biblioteca) para citar «(LOES, 2026)» con la ley original y su última reforma.
- **Resumen en kichwa:** no repite todos los cambios del resumen (beneficiarios, selección de docentes, piloto 2027); se necesita alguien que escriba en kichwa.

## Segunda revisión (7 de diciembre de 2026)

Word devuelto desde Google Docs con 2 comentarios y cambios controlados de la revisora. Copia: `temp/tesis/observaciones/tesis-con-comentarios-2026-12-07.docx`; detalle: `temp/tesis/observaciones/cambios-y-comentarios-2026-12-07.txt`.

- [ ] **N1.** Cambios controlados en tres párrafos de la introducción (primero, problema y solución), con dos frases a medias («ocasionando .» y «lo que un en la carga…») y erratas.
- [ ] **N2.** «se elimina» (en el párrafo del problema: quitó la frase del sistema anterior de la facultad).
- [ ] **N3.** «falta incluir , gestores de base de datos, sistemas operativos de acuerdo a lo que usaron» (al final de 2.3.7 Usabilidad).
