import { ValidationError } from '../../domain/errors/DomainError';
import { SesionAutenticada } from '../../domain/models/types';
import { IAuthGateway } from '../../domain/ports/repositories';
import { Email } from '../../domain/value-objects/Email';

export interface LoginInput {
  correo?: unknown;
  email?: unknown;
  password?: unknown;
}

export class LoginUseCase {
  constructor(private readonly authGateway: IAuthGateway) {}

  public async execute(input: LoginInput): Promise<SesionAutenticada> {
    const emailRaw = input.correo ?? input.email;
    const email = Email.create(emailRaw);

    if (typeof input.password !== 'string' || input.password.length === 0) {
      throw new ValidationError('La contraseña es obligatoria.');
    }

    return this.authGateway.loginConPassword(email.getValue(), input.password);
  }
}
