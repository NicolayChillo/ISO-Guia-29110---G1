import { ValidationError } from '../errors/DomainError';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Email {
  private constructor(private readonly value: string) {}

  public static create(rawEmail: unknown): Email {
    if (typeof rawEmail !== 'string' || rawEmail.trim().length === 0) {
      throw new ValidationError('El correo electrónico es obligatorio.');
    }

    const normalized = rawEmail.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) {
      throw new ValidationError('El formato del correo electrónico no es válido.');
    }

    return new Email(normalized);
  }

  public getValue(): string {
    return this.value;
  }
}
