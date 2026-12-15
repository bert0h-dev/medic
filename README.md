# medic · Sistema de gestión para el Centro Médico del Pacífico

Sistema para un centro médico ambulatorio de especialidades con 2 sedes (Rosarito y Zona Río, Tijuana): pacientes, expediente clínico electrónico, agenda, caja y facturación CFDI 4.0; después, portal del paciente, farmacia, laboratorio e imagen.

- **Análisis funcional**: [`analisis/`](analisis/00-INDICE.md)
- **Arquitectura y decisiones (ADR)**: [`docs/`](docs/README.md)
- **Plan actual**: [Fase 0 · Cimientos](docs/arquitectura/08-plan-fase-0.md)

## Requisitos

| Herramienta | Versión                                                |
| ----------- | ------------------------------------------------------ |
| Node.js     | 26 LTS (ver `.nvmrc`)                                  |
| pnpm        | 12 (se fija en `packageManager`; Corepack lo descarga) |
| Docker      | MinIO, Gotenberg y Mailpit locales; Testcontainers     |

## Primeros pasos

```bash
cp .env.example .env   # y llena las URLs de Neon y Upstash
pnpm install        # instala dependencias y los hooks de git (lefthook)
pnpm dev:infra      # MinIO, Gotenberg y Mailpit en Docker + bucket
pnpm infra:verificar # revisa servicios locales, Neon y Upstash
pnpm check          # formato + lint + tipos + pruebas
pnpm dev            # API en http://localhost:3000 (salud: /salud/vivo, /salud/listo)
```

## Scripts

| Script                 | Qué hace                                                                    |
| ---------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`             | API con recarga en caliente (worker: `pnpm --filter @medic/api dev:worker`) |
| `pnpm check`           | Todo lo que corre el CI: `format:check`, `lint`, `typecheck`, `test`        |
| `pnpm lint`            | ESLint (incluye las reglas de fronteras entre módulos)                      |
| `pnpm typecheck`       | TypeScript en modo estricto                                                 |
| `pnpm test`            | Pruebas con Vitest                                                          |
| `pnpm format`          | Formatea con Prettier                                                       |
| `pnpm dev:infra`       | Levanta MinIO, Gotenberg y Mailpit (Docker) y crea el bucket                |
| `pnpm dev:infra:down`  | Detiene los servicios locales                                               |
| `pnpm infra:verificar` | Verifica MinIO, Gotenberg, Mailpit, Neon y Upstash                          |

## Estructura

```
apps/        # api (NestJS), web (React), portal (fase 2)
packages/    # shared (tipos y esquemas), ui, i18n
infra/       # docker, terraform
tools/       # semillas y migración de datos
analisis/    # análisis funcional
docs/        # arquitectura y ADRs
```

## Convenciones

- Commits: [Conventional Commits](https://www.conventionalcommits.org/es/) en español, p. ej. `feat(agenda): política de no-show`. Los valida `commitlint` en el hook `commit-msg`.
- Términos de negocio en español; términos técnicos del framework en inglés. Ver [docs/arquitectura/07](docs/arquitectura/07-estructura-del-monorepo.md).
- Un módulo del backend solo importa la API pública (`index.ts`) de otro módulo. ESLint lo verifica.
