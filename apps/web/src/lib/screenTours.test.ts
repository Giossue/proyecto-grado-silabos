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
  });

  it('en la plantilla se explican «Vista previa», «Ver como docente» y lo que lee la IA', () => {
    expect(stepOf('/admin/plantilla', '[data-tour="template-preview"]')?.title).toBe('Vista previa');
    expect(stepOf('/admin/plantilla', '[data-tour="template-teacher-view"]')?.title).toBe('Ver como docente');
    expect(stepOf('/admin/plantilla', '[data-tour="template-selection"]')?.description).toContain('si la IA puede leerlo');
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

  it('la guía del sílabo del docente señala el botón flotante «Asistente» después de «Vista previa»', () => {
    const steps = screenTours['/docente/mis-silabos/:syllabus'] ?? [];
    expect(steps.map((item) => item.title)).toEqual(['Plazo', 'Correcciones', 'Comentario', 'Secciones', 'Su parte', 'Documentos de apoyo', 'Vista previa', 'Asistente', 'Enviar']);
    expect(steps.find((item) => item.title === 'Asistente')).toMatchObject({ selector: '[data-tour="teacher-assistant"]', side: 'left' });
  });

  it('las guías de la revisión y del sílabo explican cómo comentar una parte y qué indica «Cambiado»', () => {
    const review = screenTours['/coordinacion/revisiones/:revision'] ?? [];
    expect(review.find((item) => item.title === 'El sílabo')?.description).toContain('«Comentar»');
    expect(review.find((item) => item.selector === '[data-previous-comments]')).toBeDefined();
    expect(screenTours['/docente/mis-silabos/:syllabus']?.find((item) => item.selector === '[data-review-comment]')?.description).toContain('«Cambiado»');
  });

  it('la guía de la plantilla señala el menú «Más» del editor, no «Opciones avanzadas»', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    expect(steps.map((item) => item.selector)).not.toContain('[aria-label="Opciones avanzadas"]');
    expect(steps.find((item) => item.selector === '[data-tour="template-more"]')).toMatchObject({ title: 'Más', description: 'Editar JSON: descargue la plantilla o reemplácela con un archivo. Antes le muestra qué sílabos cambian' });
  });

  it('la guía de la plantilla explica la pestaña «Código» del bloque elegido', () => {
    expect((screenTours['/admin/plantilla'] ?? []).find((item) => item.selector === '[data-tour="template-code"]')).toMatchObject({ title: 'Código', description: 'Muestra el JSON de la sección o la tabla elegida. Cámbielo, pulse Aplicar y luego guarde' });
  });

  it('la guía de la plantilla explica la pestaña «Propiedades» de la tabla elegida', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    const properties = steps.findIndex((item) => item.selector === '[data-tour="template-properties"]');
    expect(steps[properties]).toMatchObject({ title: 'Propiedades', description: 'Con una tabla elegida, cambie sus datos y reglas con controles. Pulse Aplicar y luego guarde' });
    expect(properties).toBe(steps.findIndex((item) => item.selector === '[data-tour="template-layout"]') - 1);
  });

  it('la guía de la plantilla explica la pestaña «Diseño de tabla» entre «Propiedades» y «Código»', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    const layout = steps.findIndex((item) => item.selector === '[data-tour="template-layout"]');
    expect(steps[layout]).toMatchObject({ title: 'Diseño de tabla', description: 'Arme la tabla como se imprime: elija una celda y diga qué muestra, combine celdas o agregue filas y columnas. Pulse Aplicar y luego guarde' });
    expect(layout).toBe(steps.findIndex((item) => item.selector === '[data-tour="template-code"]') - 1);
  });

  it('la guía de la plantilla explica la pestaña «Datos y contenidos» antes del campo elegido', () => {
    const steps = screenTours['/admin/plantilla'] ?? [];
    const data = steps.findIndex((item) => item.selector === '[data-tour="template-data"]');
    expect(steps[data]).toMatchObject({ title: 'Datos y contenidos', description: 'Cree o cambie los datos automáticos y los contenidos predefinidos. Un dato que se usa no se puede borrar. Luego guarde' });
    expect(data).toBe(steps.findIndex((item) => item.selector === '[data-tour="template-selection"]') - 1);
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

  it('la guía de la plantilla habla de quién llena el campo, no de si se puede editar', () => {
    const selection = (screenTours['/admin/plantilla'] ?? []).find((item) => item.selector === '[data-tour="template-selection"]');
    expect(selection?.description).toContain('quién lo llena');
    expect(selection?.description).not.toMatch(/puede editar/);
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
