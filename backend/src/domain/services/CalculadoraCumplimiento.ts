import {
  EstadoAplicacion,
  ResultadoCumplimiento,
  ValorRespuesta,
} from '../models/types';

export interface ParametrosCalculoCumplimiento {
  totalItems: number;
  respuestas: ReadonlyArray<{ valor: ValorRespuesta | null }>;
}

/**
 * Servicio puro del Dominio que implementa la fórmula oficial de la Sección 4.5
 * y la clasificación automática de estados de la Tabla 4 de ISO-Guía 29110:
 *
 *   Cumplimiento (%) = [ (C + 0.5 * P) / (T - NA) ] * 100
 */
export class CalculadoraCumplimiento {
  public calcular(params: ParametrosCalculoCumplimiento): ResultadoCumplimiento {
    const totalItems = Math.max(0, params.totalItems);

    let cumple = 0;
    let parcial = 0;
    let noCumple = 0;
    let noAplica = 0;

    for (const respuesta of params.respuestas) {
      if (respuesta.valor === 'C') cumple += 1;
      if (respuesta.valor === 'P') parcial += 1;
      if (respuesta.valor === 'NC') noCumple += 1;
      if (respuesta.valor === 'NA') noAplica += 1;
    }

    const evaluados = cumple + parcial + noCumple + noAplica;
    const sinResponder = Math.max(0, totalItems - evaluados);
    const aplicables = Math.max(0, totalItems - noAplica);
    const avanceRevisionPorcentaje =
      totalItems === 0 ? 0 : this.redondearDosDecimales((evaluados / totalItems) * 100);

    if (totalItems === 0 || evaluados === 0) {
      return {
        totalItems,
        aplicables,
        evaluados,
        sinResponder,
        cumple,
        parcial,
        noCumple,
        noAplica,
        porcentaje: 0,
        avanceRevisionPorcentaje,
        estado: 'No iniciado',
      };
    }

    if (aplicables === 0) {
      return {
        totalItems,
        aplicables: 0,
        evaluados,
        sinResponder,
        cumple,
        parcial,
        noCumple,
        noAplica,
        porcentaje: 0,
        avanceRevisionPorcentaje,
        estado: 'No evaluable',
      };
    }

    const porcentajeExacto = ((cumple + 0.5 * parcial) / aplicables) * 100;
    const estado = this.clasificarEstado(porcentajeExacto, cumple === aplicables);

    return {
      totalItems,
      aplicables,
      evaluados,
      sinResponder,
      cumple,
      parcial,
      noCumple,
      noAplica,
      porcentaje: this.redondearDosDecimales(porcentajeExacto),
      avanceRevisionPorcentaje,
      estado,
    };
  }

  private clasificarEstado(porcentajeExacto: number, todosAplicablesCumplen: boolean): EstadoAplicacion {
    if (todosAplicablesCumplen && porcentajeExacto >= 100) {
      return 'Conforme';
    }
    if (porcentajeExacto >= 80) {
      return 'Casi conforme';
    }
    if (porcentajeExacto >= 40) {
      return 'En progreso';
    }
    return 'En inicio';
  }

  private redondearDosDecimales(valor: number): number {
    return Math.round(valor * 100) / 100;
  }
}
