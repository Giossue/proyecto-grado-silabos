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

    expect(screens.length).toBeGreaterThan(40);
    expect(screens.filter((screen) => !screenTours[screen]?.length)).toEqual([]);
  });

  it('cada marca «data-tour» que busca una guía existe en alguna pantalla', () => {
    const wanted = Object.values(screenTours).flatMap((steps) => steps.flatMap((item) => [...item.selector.matchAll(/data-tour="([a-z-]+)"/g)].map((match) => match[1]!)));

    expect([...new Set(wanted)].filter((name) => !new RegExp(`(data-tour|tour)["']?[=:] ?["'{]*["']?${name}["']`).test(sources))).toEqual([]);
  });

  it('en el proyecto de una materia se explica «El docente puede editar» y las opciones, sin la tuerca', () => {
    for (const screen of ['/coordinacion/proyecto-carrera/:malla/:subject', '/admin/carreras/:career/proyecto-carrera/:malla/:subject']) {
      expect(stepOf(screen, '[data-tour="career-teacher-choice"]')?.description, screen).toContain('«El docente puede editar»');
      expect(stepOf(screen, '[data-tour="career-teacher-choice"]')?.description, screen).toContain('opciones');
      expect(stepOf(screen, '[aria-label="Configurar campo"]'), screen).toBeUndefined();
      expect(screenTours[screen]?.at(-1)?.title, screen).toBe('Guardar información');
    }
  });

  it('en el proyecto de una carrera visto por Administración no se habla de documentos de apoyo', () => {
    expect(JSON.stringify(screenTours['/admin/carreras/:career/proyecto-carrera'])).not.toContain('apoyo');
  });

  it('la guía del proyecto de carrera explica el banco de opciones, sin «Llenar un campo» ni Excel', () => {
    for (const screen of ['/coordinacion/proyecto-carrera', '/admin/carreras/:career/proyecto-carrera']) {
      expect(stepOf(screen, '[data-tour="option-bank"]')?.description, screen).toContain('las pega en su sílabo y las puede cambiar');
      expect(stepOf(screen, '[data-tour="page-actions"]')?.description, screen).toContain('opciones');
      expect(JSON.stringify(screenTours[screen]), screen).not.toMatch(/grupo de opciones|nombre del grupo/);
      expect(JSON.stringify(screenTours[screen]), screen).not.toContain('Llenar un campo');
      expect(JSON.stringify(screenTours[screen]), screen).not.toContain('Excel');
      expect(stepOf(screen, '[data-tour="malla-selector"]'), screen).toBeUndefined();
    }
  });

  it('la guía de «Sistema» ya no habla de conectar un proveedor de IA', () => {
    expect((screenTours['/admin/configuracion/sistema'] ?? []).map((item) => item.title)).toEqual(['Correos', 'Asistente del docente', 'Biblioteca']);
  });

  it('en «Sistema» se señala el interruptor del asistente del docente', () => {
    expect(stepOf('/admin/configuracion/sistema', '[data-tour="settings-teacher-ai"]')?.description).toContain('Empieza apagado');
    expect(stepOf('/admin/configuracion/sistema', '[data-tour="settings-teacher-ai"]')?.description).toContain('«Páginas confiables»');
  });

  it('en la plantilla se explican «Vista previa» y «Ver como docente»', () => {
    expect(stepOf('/admin/plantilla', '[data-tour="template-preview"]')?.title).toBe('Vista previa');
    expect(stepOf('/admin/plantilla', '[data-tour="template-teacher-view"]')?.title).toBe('Ver como docente');
  });

  it('el docente ve en la guía cómo elegir opciones y usar el asistente', () => {
    expect(stepOf('/docente/mis-silabos/:syllabus', '.teacher-form')?.description).toContain('«Elegir varias»');
    const assistant = stepOf('/docente/mis-silabos/:syllabus', '[data-tour="teacher-assistant"]')?.description;
    expect(assistant).toContain('no escriba datos personales');
    expect(assistant).not.toMatch(/DeepSeek|IA externa/i);
  });

  it('el paso de accesibilidad abre hacia la derecha, porque su botón está abajo a la izquierda', () => {
    expect(stepOf('/docente/mis-silabos', '[aria-label="Abrir preferencias de accesibilidad"]')?.side).toBe('right');
  });

  it('perfil, seguridad y avisos tienen guía en todos los roles', () => {
    for (const role of ['admin', 'coordinacion', 'docente', 'biblioteca']) {
      for (const screen of ['configuracion/perfil', 'configuracion/seguridad', 'notificaciones']) {
        expect(screenTours[`/${role}/${screen}`]?.length, `/${role}/${screen}`).toBeGreaterThan(0);
      }
    }
    expect(screenTours['/docente/configuracion/notificaciones']?.[0]?.selector).toBe('[data-tour="email-notices"]');
  });

  it('el editor del sílabo del docente tiene su propia guía, que termina en «Enviar»', () => {
    const steps = screenTours['/docente/mis-silabos/:syllabus'] ?? [];
    expect(steps.map((item) => item.title)).toContain('Enviar');
    expect(steps.at(-1)?.selector).toBe('[data-tour="syllabus-submit"]');
  });

  it('la guía del sílabo del docente señala el botón «Asistente IA» de la cabecera después de «Vista previa»', () => {
    const steps = screenTours['/docente/mis-silabos/:syllabus'] ?? [];
    expect(steps.map((item) => item.title)).toEqual(['Plazo', 'Correcciones', 'Comentario', 'Secciones', 'Su parte', 'Documentos de apoyo', 'Vista previa', 'Asistente IA', 'Enviar']);
    expect(steps.find((item) => item.title === 'Asistente IA')).toMatchObject({ selector: '[data-tour="teacher-assistant"]', side: 'bottom' });
    expect(steps.find((item) => item.title === 'Asistente IA')?.description).toContain('ventana a la derecha');
  });

  it('la guía de la plantilla no señala ningún asistente: después de «Ver como docente» sigue «Guardar»', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    const titles = steps.map((item) => item.title);
    expect(titles.indexOf('Guardar')).toBe(titles.indexOf('Ver como docente') + 1);
    expect(titles.filter((title) => /asistente/i.test(title))).toEqual([]);
    expect(steps.filter((item) => /asistente|template-assistant/i.test(`${item.selector} ${item.description}`))).toEqual([]);
  });

  it('las guías de la revisión y del sílabo explican cómo comentar una parte y qué indica «Cambiado»', () => {
    const review = screenTours['/coordinacion/revisiones/:revision'] ?? [];
    expect(review.find((item) => item.title === 'El sílabo')?.description).toContain('«Comentar»');
    expect(review.find((item) => item.selector === '[data-previous-comments]')).toBeDefined();
    expect(screenTours['/docente/mis-silabos/:syllabus']?.find((item) => item.selector === '[data-review-comment]')?.description).toContain('«Cambiado»');
  });

  it('la guía de la plantilla señala «Ajustes de la plantilla» de la barra, sin «Datos», «Diseño», «Más» ni el JSON', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    const selectors = steps.map((item) => item.selector);
    expect(selectors).not.toContain('[aria-label="Opciones avanzadas"]');
    for (const gone of ['[data-tour="template-data"]', '[data-tour="template-design"]', '[data-tour="template-more"]']) expect(selectors).not.toContain(gone);
    expect(JSON.stringify(steps)).not.toContain('Plantilla como JSON');
    expect(steps.find((item) => item.selector === '[data-tour="template-settings"]')).toMatchObject({ title: 'Ajustes de la plantilla', description: '«Datos»: datos del sistema y contenidos predefinidos. «Diseño»: logo, página, letra y colores' });
  });

  it('la guía de la plantilla señala el botón «Agregar» de la sección y la flecha para plegar', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    expect(steps.find((item) => item.title === 'Agregar')).toMatchObject({ selector: '[data-section-add]', description: 'Agrega una pregunta o un texto fijo al final de la sección, o una sección nueva debajo' });
    expect(steps.find((item) => item.title === 'Plegar')).toMatchObject({ selector: '[data-section-toggle]', description: 'Abre o cierra una sección' });
    expect(steps.map((item) => item.selector)).not.toContain('[data-tour="template-add"]');
  });

  it('la guía de la plantilla señala el botón «Ajustes» de la tarjeta, no la marca de la condición', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    expect(steps.find((item) => item.title === 'Ajustes')).toMatchObject({ selector: '[data-card-settings-open]', description: 'Si el docente puede modificarlo, si la IA lo lee, cuándo se muestra y el formato' });
    expect(steps.map((item) => item.selector)).not.toContain('[data-condition-badge]');
  });

  it('la guía de la plantilla empieza en «Editar» y la hoja, y luego recorre las tarjetas y su barra', () => {
    expect((screenTours['/admin/plantilla'] ?? []).map((item) => item.title)).toEqual([
      'Editar', 'La hoja', 'Volver', 'Formulario y Documento', 'Tarjetas', 'Plegar', 'Mover', 'Tipo de pregunta', 'Ajustes', 'Agregar', 'Ajustes de la plantilla', 'Vista previa', 'Ver como docente', 'Guardar',
    ]);
  });

  it('la guía de la plantilla ya no señala las partes de la hoja editable', () => {
    const selectors = (screenTours['/admin/plantilla'] ?? []).map((item) => item.selector);
    for (const gone of ['[aria-label="Formato del texto"]', '[data-tour="template-selection"]', '[data-tour="template-properties"]', '[data-tour="template-layout"]', '[data-tour="template-code"]']) expect(selectors).not.toContain(gone);
    expect(JSON.stringify(screenTours['/admin/plantilla'])).not.toMatch(/Escriba directo|Editar JSON|Dato automático/);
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
    expect(JSON.stringify(screenTours['/admin/plantilla'])).not.toMatch(/puede editar|editable/);
  });

  it('las guías siguen el orden de revisión: Coordinación, después Biblioteca y al final la firma del docente', () => {
    const queue = (screenTours['/coordinacion/revisiones'] ?? []).find((item) => item.title === 'Sílabos')?.description;
    const library = (screenTours['/biblioteca/revisiones/:revision'] ?? []).find((item) => item.title === 'Qué puede hacer')?.description;
    const submit = stepOf('/docente/mis-silabos/:syllabus', '[data-tour="syllabus-submit"]')?.description;
    expect(queue).toContain('después pasa a Biblioteca');
    expect(queue).not.toContain('ya verificada por Biblioteca');
    expect(library).toContain('el docente firma al final');
    expect(library).not.toContain('coordinación');
    expect(submit).toContain('Cuando Coordinación y Biblioteca lo aprueben, vuelva para firmarlo');
  });
});
