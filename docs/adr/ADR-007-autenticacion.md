# ADR-007 · Autenticación propia con sesiones opacas y TOTP

- **Estado**: Aceptado
- **Fecha**: 2026-12-14
- **Relacionado con**: RF-USR-04 a 06, ADR-004, arquitectura/03 §2

## Contexto

- Se necesita 2FA obligatorio para el personal, cierre por inactividad configurable por rol, revocación inmediata y bitácora de accesos.
- Portabilidad entre nubes (ADR-004): no conviene depender de Cognito, Entra ID B2C o Firebase Auth.
- Hay estaciones compartidas en recepción.

## Decisión

1. **Sesiones opacas en el servidor** (token aleatorio de 256 bits en cookie `HttpOnly; Secure; SameSite=Strict`), con SHA-256 del token en PostgreSQL (fuente de verdad) y en Redis (validación rápida).
2. Contraseñas con **Argon2id**; **TOTP (RFC 6238)** obligatorio para el personal, con códigos de recuperación.
3. Expiración por inactividad por rol (15/30 min) y absoluta de 12 h; revocar = borrar de Redis y marcar en la BD (efecto inmediato).
4. Librerías maduras: `@node-rs/argon2`, `otplib`; sin implementar criptografía propia.
5. El portal del paciente (fase 2) tendrá su propio flujo (OTP por WhatsApp/correo) y otro nombre de cookie.
6. SSO (Google/Microsoft) queda como mejora futura vía OIDC, sin reemplazar este mecanismo.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| **Sesiones propias + TOTP** ✅ | Control total; revocación inmediata; portable; simple para una SPA del mismo dominio | Responsabilidad de implementarlo bien (mitigada con librerías y pruebas) |
| JWT sin estado | No consulta la BD | Revocación difícil; tokens en JS expuestos a XSS si se guardan en localStorage |
| Keycloak | Completo (SSO, 2FA, políticas) | Otro servicio que operar; pesado para una persona |
| Servicio de identidad de la nube | Administrado | Atadura al proveedor; datos de usuarios posiblemente fuera de México |

## Consecuencias

- ✅ Cerrar todas las sesiones de un empleado dado de baja es inmediato.
- ✅ Sin dependencias de un proveedor de identidad.
- ⚠️ Pruebas obligatorias: bloqueo por intentos, expiración, CSRF, fijación de sesión (se rota el token al iniciar sesión y al verificar el 2FA).
