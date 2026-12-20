import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { screenTours } from '@/lib/screenTours';

const sources = Object.entries(import.meta.glob<string>('../**/*.tsx', { query: '?raw', import: 'default', eager: true }))
  .filter(([path]) => !path.includes('.test.'))
  .map(([, text]) => text)
  .join('\n');

const helpScreenKeys = (): string[] => Object.keys(JSON.parse(readFileSync(join(process.cwd(), '../api/src/server/operations/screenHelpCatalog.json'), 'utf8')) as object);

const stepOf = (screen: string, selector: string) => (screenTours[screen] ?? []).find((item) => item.selector === selector);

describe('screenTours', () => {
  it('toda pantalla con ayuda tiene pasos que señalan dónde pulsar', () => {
    const screens = helpScreenKeys();

    expect(screens.length).toBeGreaterThan(30);
    expect(screens.filter((screen) => !screenTours[screen]?.length)).toEqual([]);
  });

  it('cada marca «data-tour» que busca una guía existe en alguna pantalla', () => {
    const wanted = Object.values(screenTours).flatMap((steps) => steps.flatMap((item) => [...item.selector.matchAll(/data-tour="([a-z-]+)"/g)].map((match) => match[1]!)));

    expect([...new Set(wanted)].filter((name) => !new RegExp(`(data-tour|tour)["']?[=:] ?["'{]*["']?${name}["']`).test(sources))).toEqual([]);
  });

  it('en el proyecto de una carrera visto por Administración no se habla de documentos de apoyo', () => {
    expect(JSON.stringify(screenTours['/admin/facultades-y-carreras/carreras/:career/proyecto-carrera'])).not.toContain('apoyo');
  });

  it('la guía del proyecto de carrera explica el banco de opciones, sin «Llenar un campo» ni Excel', () => {
    for (const screen of ['/coordinacion/proyecto-carrera/banco-de-opciones', '/admin/facultades-y-carreras/carreras/:career/proyecto-carrera']) {
      expect(stepOf(screen, '[data-tour="option-bank"]')?.description, screen).toContain('las pega en su sílabo y las puede cambiar');
      expect(stepOf(screen, '[data-tour="page-actions"]')?.description, screen).toContain('opciones');
      expect(stepOf(screen, '[data-tour="option-bank"]')?.description, screen).toContain('con el lápiz cambia su nombre');
      expect(JSON.stringify(screenTours[screen]), screen).not.toContain('Llenar un campo');
      expect(JSON.stringify(screenTours[screen]), screen).not.toContain('Excel');
      expect(stepOf(screen, '[data-tour="malla-selector"]'), screen).toBeUndefined();
    }
  });

  it('la guía de «Sistema» ya no habla de conectar un proveedor de IA', () => {
    expect((screenTours['/admin/configuracion'] ?? []).map((item) => item.title)).toEqual(['Sus datos', 'Por correo', 'Correos', 'Asistente del docente']);
  });

  it('en «Sistema» se señala el interruptor del asistente del docente', () => {
    expect(stepOf('/admin/configuracion', '[data-tour="settings-teacher-ai"]')?.description).toContain('Empieza apagado');
    expect(stepOf('/admin/configuracion', '[data-tour="settings-teacher-ai"]')?.description).toContain('«Páginas confiables»');
  });

  it('en la plantilla se explican «Editar documento» y «Ver como docente»', () => {
    expect(stepOf('/admin/plantilla-silabo', '[data-tour="template-document"]')?.description).toContain('«{{»');
    expect(stepOf('/admin/plantilla-silabo', '[data-tour="template-teacher-view"]')?.title).toBe('Ver como docente');
  });

  it('el docente ve en la guía cómo responder y usar el asistente', () => {
    const assistant = stepOf('/docente/mis-silabos/:syllabus', '[data-tour="teacher-assistant"]')?.description;
    expect(assistant).toContain('no escriba datos personales');
    expect(assistant).not.toMatch(/DeepSeek|IA externa/i);
  });

  it('el paso de accesibilidad abre hacia abajo, porque su botón está en la barra superior', () => {
    expect(stepOf('/docente/mis-silabos', '[aria-label="Abrir preferencias de accesibilidad"]')?.side).toBe('bottom');
  });

  it('Configuración tiene guía en todos los roles, con sus tres secciones', () => {
    for (const role of ['admin', 'coordinacion', 'docente', 'biblioteca']) {
      expect(screenTours[`/${role}/configuracion`]?.length, `/${role}/configuracion`).toBeGreaterThan(0);
    }
    expect(screenTours['/docente/configuracion']?.map((item) => item.selector)).toEqual(['[data-tour="profile-readonly"]', '[data-tour="security-reset"]', '[data-tour="email-notices"]']);
  });

  it('el editor del sílabo del docente tiene su propia guía, que termina en «Enviar»', () => {
    const steps = screenTours['/docente/mis-silabos/:syllabus'] ?? [];
    expect(steps.map((item) => item.title)).toContain('Enviar');
    expect(steps.at(-1)?.selector).toBe('[data-tour="syllabus-submit"]');
  });

  it('la guía del sílabo del docente señala el botón «Asistente IA» de la cabecera después de «Vista previa»', () => {
    const steps = screenTours['/docente/mis-silabos/:syllabus'] ?? [];
    expect(steps.map((item) => item.title)).toEqual(['Plazo', 'Correcciones', 'Comentario', 'Secciones', 'Su parte', 'Asistente IA', 'Vista previa', 'Más acciones', 'Enviar']);
    expect(steps.find((item) => item.title === 'Asistente IA')).toMatchObject({ selector: '[data-tour="teacher-assistant"]', side: 'bottom' });
    expect(steps.find((item) => item.title === 'Asistente IA')?.description).toContain('ventana a la derecha');
  });

  it('la guía de la plantilla no señala ningún asistente: termina en «Guardar»', () => {
    const steps = screenTours['/admin/plantilla-silabo'] ?? [];
    const titles = steps.map((item) => item.title);
    expect(titles.at(-1)).toBe('Guardar');
    expect(titles.filter((title) => /asistente/i.test(title))).toEqual([]);
    expect(steps.filter((item) => /asistente|template-assistant/i.test(`${item.selector} ${item.description}`))).toEqual([]);
  });

  it('la guía de la revisión señala las acciones y el PDF, donde se comenta el texto seleccionado, y la del sílabo señala el comentario de cada campo', () => {
    const review = screenTours['/coordinacion/revision/cola/:revision'] ?? [];
    expect(review.map((item) => item.selector)).toEqual(['[data-tour="page-actions"]', '[data-tour="page-tools"] [aria-label="Más"]', '[data-review-document]']);
    expect(review[0]?.description).toContain('nota para el docente');
    expect(review[1]?.description).toContain('historial');
    expect(review[2]?.description).toContain('ícono de comentar al lado de un campo');
    expect(JSON.stringify(review)).not.toMatch(/«Agregar»|comparar|previous-comments/i);
    expect(screenTours['/docente/mis-silabos/:syllabus']?.find((item) => item.selector === '[data-review-comment]')?.description).toBe('Lo que piden corregir en este campo');
  });

  it('la guía de la plantilla no señala «Ajustes», «Datos», «Diseño», «Más» ni el JSON', () => {
    const steps = screenTours['/admin/plantilla-silabo'] ?? [];
    const selectors = steps.map((item) => item.selector);
    expect(selectors).not.toContain('[aria-label="Opciones avanzadas"]');
    for (const gone of ['[data-tour="template-settings"]', '[data-tour="template-data"]', '[data-tour="template-design"]', '[data-tour="template-more"]']) expect(selectors).not.toContain(gone);
    expect(JSON.stringify(steps)).not.toContain('Plantilla como JSON');
  });

  it('la guía de la plantilla señala el botón de agregar de la sección elegida y la flecha para plegar', () => {
    const steps = screenTours['/admin/plantilla-silabo'] ?? [];
    expect(steps.find((item) => item.title === 'Agregar')).toMatchObject({ selector: '[data-section-aside]', description: 'Con una sección elegida, agrega otra debajo. Con una pregunta elegida, los botones salen a su derecha' });
    expect(steps.find((item) => item.title === 'Contraer')).toMatchObject({ selector: '[data-section-toggle]', description: 'Abre o cierra una sección' });
    expect(steps.map((item) => item.selector)).not.toContain('[data-tour="template-add"]');
  });

  it('la guía de la plantilla señala la línea de la pregunta, porque lo demás está dentro de la tarjeta abierta', () => {
    const steps = screenTours['/admin/plantilla-silabo'] ?? [];
    expect(steps.find((item) => item.title === 'Pregunta')).toMatchObject({ selector: '[data-card-summary]', description: 'Al abrirla elige cómo responde el docente. Abajo: si es obligatoria, duplicar, eliminar y más ajustes' });
    expect(steps.map((item) => item.selector)).not.toContain('[data-card-settings-open]');
  });

  it('la guía de la plantilla empieza en sus cuatro opciones, y luego recorre las tarjetas y su barra', () => {
    expect((screenTours['/admin/plantilla-silabo'] ?? []).map((item) => item.title)).toEqual([
      'Editar formulario', 'Editar documento', 'Ver como docente', 'Ver formato', 'Volver', 'Tarjetas', 'Contraer', 'Mover', 'Pregunta', 'Agregar', 'Guardar',
    ]);
  });

  it('la guía de la plantilla ya no señala las partes de la hoja editable', () => {
    const selectors = (screenTours['/admin/plantilla-silabo'] ?? []).map((item) => item.selector);
    for (const gone of ['[aria-label="Formato del texto"]', '[data-tour="template-selection"]', '[data-tour="template-properties"]', '[data-tour="template-layout"]', '[data-tour="template-code"]']) expect(selectors).not.toContain(gone);
    expect(JSON.stringify(screenTours['/admin/plantilla-silabo'])).not.toMatch(/Escriba directo|Editar JSON|Dato automático/);
  });

  it('«Mis sílabos» resalta la lista de tarjetas, no una tabla que no existe', () => {
    const selectors = (screenTours['/docente/mis-silabos'] ?? []).map((item) => item.selector);
    expect(selectors).toContain('ul[aria-label="Mis sílabos"]');
    expect(selectors).not.toContain('[data-slot="table-container"]');
  });

  it.each([
    ['/coordinacion/malla', 'Elija qué malla ver o cambiar. Al final de la lista puede crear otra'],
    ['/coordinacion/materias-asignaciones', 'Se ve una malla a la vez. Elija aquí cuál'],
  ])('la guía de %s señala el desplegable de malla', (screen, description) => {
    const found = (screenTours[screen] ?? []).filter((item) => item.selector === '[data-tour="malla-selector"]');
    expect(found).toEqual([expect.objectContaining({ title: 'Malla', description })]);
  });

  it('la guía de «Materias y asignaciones» empieza por la malla y conserva sus demás pasos', () => {
    expect((screenTours['/coordinacion/materias-asignaciones'] ?? []).map((item) => item.title)).toEqual(['Malla', 'Buscar', 'Materias', 'Para lo marcado']);
  });

  it('la guía de la plantilla no habla de si un campo se puede editar', () => {
    expect(JSON.stringify(screenTours['/admin/plantilla-silabo'])).not.toMatch(/puede editar|editable/);
  });

  it('las guías siguen el orden de revisión: Coordinación, después Biblioteca y al final la firma del docente', () => {
    const queue = (screenTours['/coordinacion/revision/cola'] ?? []).find((item) => item.title === 'Sílabos')?.description;
    const library = (screenTours['/biblioteca/revision/cola/:revision'] ?? []).find((item) => item.title === 'Qué puede hacer')?.description;
    const submit = stepOf('/docente/mis-silabos/:syllabus', '[data-tour="syllabus-submit"]')?.description;
    expect(queue).toContain('después pasa a Biblioteca');
    expect(queue).not.toContain('ya verificada por Biblioteca');
    expect(library).toContain('el docente firma al final');
    expect(library).not.toContain('coordinación');
    expect(submit).toContain('Cuando Coordinación y Biblioteca lo aprueben, vuelva para firmarlo');
  });

  it('«Marcar todo» señala las herramientas de la página, donde está ese botón', () => {
    const target = (screen: string, title: string) => screenTours[screen]?.find((item) => item.title === title)?.selector;
    expect(target('/docente/notificaciones', 'Marcar todo')).toBe('[data-tour="page-tools"]');
  });

  it('el historial de Docente y Biblioteca está en el menú lateral, no en un botón de la pantalla', () => {
    for (const screen of ['/docente/mis-silabos', '/biblioteca/revision/cola']) {
      expect(screenTours[screen]?.some((item) => item.title === 'Historial'), screen).toBe(false);
      expect(screenTours[screen]?.some((item) => item.selector === '[data-sidebar="sidebar"]'), screen).toBe(true);
    }
  });
});
