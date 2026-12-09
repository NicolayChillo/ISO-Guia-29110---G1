import { ValidationError } from '../errors/DomainError';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class IdentificadorUuid {
  private constructor(private readonly value: string) {}

  public static create(rawId: unknown, fieldName = 'id'): IdentificadorUuid {
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      throw new ValidationError(`El identificador "${fieldName}" es obligatorio.`);
    }

    const trimmed = rawId.trim().toLowerCase();
    if (!UUID_PATTERN.test(trimmed)) {
      throw new ValidationError(`El identificador "${fieldName}" debe ser un UUID válido.`);
    }

    return new IdentificadorUuid(trimmed);
  }

  public getValue(): string {
    return this.value;
  }
}
