import { describe, expect, it } from 'vitest';
import { CalculadoraCumplimiento } from '../../src/domain/services/CalculadoraCumplimiento';
import { Email } from '../../src/domain/value-objects/Email';
import { IdentificadorUuid } from '../../src/domain/value-objects/IdentificadorUuid';

describe('Value Objects del Dominio', () => {
  it('cuando el correo tiene mayúsculas y espacios, Email lo normaliza en minúsculas', () => {
    const email = Email.create('  JJVillarroel1@ESPE.edu.ec ');
    expect(email.getValue()).toBe('jjvillarroel1@espe.edu.ec');
  });

  it('cuando el correo no tiene formato válido, Email lanza error de validación', () => {
    expect(() => Email.create('correo-invalido')).toThrow(/correo/i);
  });

  it('cuando se pasa un UUID v4 válido, IdentificadorUuid lo acepta', () => {
    const id = IdentificadorUuid.create('550e8400-e29b-41d4-a716-446655440000', 'organizacion_id');
    expect(id.getValue()).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  it('cuando se pasa un identificador no UUID, IdentificadorUuid lanza error de validación', () => {
    expect(() => IdentificadorUuid.create('no-es-uuid', 'organizacion_id')).toThrow(/organizacion_id/i);
  });
});

describe('CalculadoraCumplimiento (Sección 4.5 y Tabla 4 ISO-Guía 29110)', () => {
  const calculadora = new CalculadoraCumplimiento();

  it('cuando no hay ítems evaluados (0 respuestas), retorna 0% y estado "No iniciado"', () => {
    const resultado = calculadora.calcular({
      totalItems: 13,
      respuestas: [],
    });

    expect(resultado.porcentaje).toBe(0);
    expect(resultado.estado).toBe('No iniciado');
    expect(resultado.sinResponder).toBe(13);
  });

  it('cuando de 10 ítems hay 4 Cumple, 2 Parcial, 2 No cumple y 2 No aplica, retorna 62.5% y "En progreso"', () => {
    const resultado = calculadora.calcular({
      totalItems: 10,
      respuestas: [
        { valor: 'C' }, { valor: 'C' }, { valor: 'C' }, { valor: 'C' },
        { valor: 'P' }, { valor: 'P' },
        { valor: 'NC' }, { valor: 'NC' },
        { valor: 'NA' }, { valor: 'NA' },
      ],
    });

    expect(resultado.porcentaje).toBe(62.5);
    expect(resultado.estado).toBe('En progreso');
    expect(resultado.aplicables).toBe(8);
  });

  it('cuando de 10 ítems solo se respondieron 4 (2 C, 1 P, 1 NC), retorna 25% ("En inicio") y avance de revisión 40%', () => {
    const resultado = calculadora.calcular({
      totalItems: 10,
      respuestas: [
        { valor: 'C' },
        { valor: 'C' },
        { valor: 'P' },
        { valor: 'NC' },
      ],
    });

    expect(resultado.porcentaje).toBe(25);
    expect(resultado.estado).toBe('En inicio');
    expect(resultado.avanceRevisionPorcentaje).toBe(40);
  });

  it('cuando hay ítems evaluados pero todos son No cumple (0%), clasifica como "En inicio" y no como "No iniciado"', () => {
    const resultado = calculadora.calcular({
      totalItems: 5,
      respuestas: [{ valor: 'NC' }, { valor: 'NC' }],
    });

    expect(resultado.porcentaje).toBe(0);
    expect(resultado.estado).toBe('En inicio');
  });

  it('cuando el cumplimiento es 85% (8 C, 1 P, 1 NC de 10), retorna "Casi conforme"', () => {
    const resultado = calculadora.calcular({
      totalItems: 10,
      respuestas: [
        { valor: 'C' }, { valor: 'C' }, { valor: 'C' }, { valor: 'C' },
        { valor: 'C' }, { valor: 'C' }, { valor: 'C' }, { valor: 'C' },
        { valor: 'P' },
        { valor: 'NC' },
      ],
    });

    expect(resultado.porcentaje).toBe(85);
    expect(resultado.estado).toBe('Casi conforme');
  });

  it('cuando todos los ítems aplicables cumplen (8 C y 2 NA de 10), retorna 100% y "Conforme"', () => {
    const resultado = calculadora.calcular({
      totalItems: 10,
      respuestas: [
        { valor: 'C' }, { valor: 'C' }, { valor: 'C' }, { valor: 'C' },
        { valor: 'C' }, { valor: 'C' }, { valor: 'C' }, { valor: 'C' },
        { valor: 'NA' }, { valor: 'NA' },
      ],
    });

    expect(resultado.porcentaje).toBe(100);
    expect(resultado.estado).toBe('Conforme');
  });

  it('cuando todos los ítems de la norma se marcan como No aplica (T - NA = 0), retorna 0% y "No evaluable"', () => {
    const resultado = calculadora.calcular({
      totalItems: 3,
      respuestas: [{ valor: 'NA' }, { valor: 'NA' }, { valor: 'NA' }],
    });

    expect(resultado.porcentaje).toBe(0);
    expect(resultado.estado).toBe('No evaluable');
  });
});
