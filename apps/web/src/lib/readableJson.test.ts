import { describe, expect, it } from 'vitest';
import { readableJson } from './readableJson';

const cell = { texto: 'Unidad No.', estilo: 'encabezado', filas_combinadas: 2 };
const template = {
    colores: { azul_claro: '#C3D4EA' },
    tablas: {
        unidades: {
            diseño: [{ tipo: 'tabla', filas: [{ celdas: [cell, { numeracion: true }, { campo: 'nombre', columnas_combinadas: 4 }, { texto: 'x'.repeat(200) }] }] }],
        },
    },
    vacio: [],
    nada: {},
    nulo: null,
};

describe('readableJson', () => {
    it('escribe JSON válido sin cambiar ningún dato', () => {
        expect(JSON.parse(readableJson(template))).toEqual(template);
    });

    it('deja cada celda corta en una sola línea y parte lo que no cabe', () => {
        const lines = readableJson(template).split('\n');

        expect(lines.map((line) => line.trim())).toContain('{"texto": "Unidad No.", "estilo": "encabezado", "filas_combinadas": 2},');
        expect(lines.filter((line) => line.length > 120 && !line.includes('xxx'))).toEqual([]);
        expect(lines[0]).toBe('{');
        expect(lines.map((line) => line.trim())).toContain('"vacio": [],');
        expect(lines.some((line) => line.includes('"celdas": ['))).toBe(true);
    });

    it('escribe en una línea lo que cabe entero', () => {
        expect(readableJson({ a: [1, 2], b: {} })).toBe('{"a": [1, 2], "b": {}}');
    });
});
