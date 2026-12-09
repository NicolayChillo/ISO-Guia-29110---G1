import { describe, expect, it } from 'vitest';
import { RolVse, UsuarioPerfil } from '../../src/domain/models/types';
import {
  esAdministradorPlataforma,
  usuarioPerteneceOrganizacion,
  usuarioTieneRolVseEnOrganizacion,
} from '../../src/domain/services/AccesoOrganizacion';

const ORG_PROPIA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_AJENA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const ROLES_VSE: ReadonlyArray<RolVse> = [
  'GP',
  'LT',
  'AN',
  'DIS',
  'PR',
  'ET',
  'CL',
];

function crearUsuarioConRoles(
  rolesVse: RolVse[],
  overrides: Partial<UsuarioPerfil> = {},
): UsuarioPerfil {
  return {
    id: '99999999-9999-4999-8999-999999999991',
    nombre: 'Usuario VSE',
    correo: 'usuario@vse.ec',
    rol: 'evaluador',
    rolVsePredeterminado: rolesVse[0] ?? null,
    organizaciones: [
      {
        organizacionId: ORG_PROPIA,
        rolesVse,
      },
    ],
    ...overrides,
  };
}

describe('AccesoOrganizacion (reglas puras de autorización)', () => {
  describe('roles VSE del Perfil Básico', () => {
    it.each(ROLES_VSE)(
      'cuando el usuario tiene el rol %s en la organización propia, lo reconoce',
      (rol) => {
        const usuario = crearUsuarioConRoles([rol]);

        expect(usuarioTieneRolVseEnOrganizacion(usuario, ORG_PROPIA, rol)).toBe(
          true,
        );
      },
    );

    it.each(ROLES_VSE)(
      'cuando el usuario consulta el rol %s en una organización ajena, lo rechaza',
      (rol) => {
        const usuario = crearUsuarioConRoles([rol]);

        expect(usuarioTieneRolVseEnOrganizacion(usuario, ORG_AJENA, rol)).toBe(
          false,
        );
      },
    );

    it('cuando el usuario tiene varios roles, reconoce cada uno de los asignados', () => {
      const usuario = crearUsuarioConRoles(['GP', 'AN', 'PR']);

      for (const rol of ['GP', 'AN', 'PR'] as const) {
        expect(
          usuarioTieneRolVseEnOrganizacion(usuario, ORG_PROPIA, rol),
        ).toBe(true);
      }
    });

    it('cuando el rol no está asignado en la organización, lo rechaza aunque exista en otra organización', () => {
      const usuario = crearUsuarioConRoles(['GP', 'AN']);

      expect(usuarioTieneRolVseEnOrganizacion(usuario, ORG_PROPIA, 'CL')).toBe(
        false,
      );
      expect(usuarioTieneRolVseEnOrganizacion(usuario, ORG_PROPIA, 'LT')).toBe(
        false,
      );
    });

    it('cuando el usuario no tiene ninguna organización asignada, rechaza todos los roles', () => {
      const usuario = crearUsuarioConRoles([], { organizaciones: [] });

      for (const rol of ROLES_VSE) {
        expect(
          usuarioTieneRolVseEnOrganizacion(usuario, ORG_PROPIA, rol),
        ).toBe(false);
      }
    });

    it('cuando el rol pertenece a otra organización, no lo considera válido para la organización consultada', () => {
      const usuario = crearUsuarioConRoles([], {
        organizaciones: [
          {
            organizacionId: ORG_AJENA,
            rolesVse: ['CL'],
          },
        ],
      });

      expect(
        usuarioTieneRolVseEnOrganizacion(usuario, ORG_PROPIA, 'CL'),
      ).toBe(false);
      expect(
        usuarioTieneRolVseEnOrganizacion(usuario, ORG_AJENA, 'CL'),
      ).toBe(true);
    });
  });

  describe('pertenencia a la organización', () => {
    it('cuando la organización está asignada, confirma la pertenencia', () => {
      const usuario = crearUsuarioConRoles(['GP']);

      expect(usuarioPerteneceOrganizacion(usuario, ORG_PROPIA)).toBe(true);
    });

    it('cuando la organización es ajena, rechaza la pertenencia', () => {
      const usuario = crearUsuarioConRoles(['GP']);

      expect(usuarioPerteneceOrganizacion(usuario, ORG_AJENA)).toBe(false);
    });

    it('cuando el usuario no tiene organizaciones, rechaza cualquier organización', () => {
      const usuario = crearUsuarioConRoles([], { organizaciones: [] });

      expect(usuarioPerteneceOrganizacion(usuario, ORG_PROPIA)).toBe(false);
      expect(usuarioPerteneceOrganizacion(usuario, ORG_AJENA)).toBe(false);
    });
  });

  describe('administrador de plataforma', () => {
    it('cuando el rol de plataforma es administrador, habilita el bypass', () => {
      const administrador = crearUsuarioConRoles([], {
        rol: 'administrador',
        rolVsePredeterminado: null,
        organizaciones: [],
      });

      expect(esAdministradorPlataforma(administrador)).toBe(true);
      // El bypass es independiente de la pertenencia: no requiere organización.
      expect(
        usuarioPerteneceOrganizacion(administrador, ORG_PROPIA),
      ).toBe(false);
    });

    it.each(['evaluador', 'consultor'] as const)(
      'cuando el rol de plataforma es %s, no habilita el bypass',
      (rol) => {
        const usuario = crearUsuarioConRoles(['GP'], { rol });

        expect(esAdministradorPlataforma(usuario)).toBe(false);
      },
    );

    it('cuando el administrador no tiene roles VSE asignados, las reglas de rol VSE siguen siendo explícitas', () => {
      const administrador = crearUsuarioConRoles([], {
        rol: 'administrador',
        rolVsePredeterminado: null,
        organizaciones: [],
      });

      expect(
        usuarioTieneRolVseEnOrganizacion(administrador, ORG_PROPIA, 'GP'),
      ).toBe(false);
    });
  });
});
