# ADR-005 · Firma electrónica: CA interna + PIN + sello de tiempo; e.firma opcional

- **Estado**: Propuesto — pendiente de validación jurídica (P-03)
- **Fecha**: 2026-12-14
- **Relacionado con**: analisis/12 §4, analisis/18 (respuesta 13, DEC-07), NOM-004, NOM-024, NOM-151

## Contexto

- La NOM-004 exige que las notas lleven nombre, cédula y firma del médico y que no se alteren.
- El jurídico de CMP acepta **e.firma (FIEL)** o **firma simple con certificado digital**, y pide evidencia fuerte: **hash + timestamp + certificado**.
- Firmar cada nota con la FIEL (archivo `.key` + contraseña) en cada consulta es lento para el médico.
- Los pasantes requieren **co-firma** del titular.

## Decisión

1. **CA interna**: una raíz generada fuera de línea (llave guardada en frío) y una intermedia cuya llave vive en el KMS del proveedor. La intermedia emite un certificado X.509 (ECDSA P-256, vigencia 2 años) para cada médico, pasante y responsable sanitario.
2. **Protección de la llave privada del usuario** (doble candado):
   - Se cifra con una clave derivada del **PIN** del usuario (Argon2id, sal propia).
   - El resultado se cifra otra vez con una DEK envuelta por el KMS.
   - Robar la BD no basta (falta el KMS y el PIN); con acceso solo al servidor tampoco se puede firmar sin el PIN.
3. **Al firmar**: JSON canónico del documento (RFC 8785) → SHA-256 → firma CMS *detached* → se guarda en `firma.firma` con el certificado. La llave se descifra solo en memoria y se descarta.
4. **Sello de tiempo**: RFC 3161 de una TSA y/o constancia **NOM-151** de un PSC acreditado, solicitado de forma asíncrona. Modalidad **por documento** o **por lote diario** (raíz de un árbol de Merkle de los hashes del día, con la prueba de inclusión de cada documento), según costo y opinión jurídica.
5. **Co-firma**: la nota del pasante lleva dos firmas sobre el mismo hash (`autor` y `cofirmante`); solo con ambas pasa a `firmada`.
6. **e.firma opcional**: firma en el navegador con la FIEL del médico (la `.key` nunca sale de su equipo; se usa Web Crypto + `@peculiar/x509`), para quien la prefiera o para documentos que la exijan. Se agrega después del MVP si se pide.
7. **Verificación pública**: QR en el PDF → `/verificar/{token}` muestra firmante, cédula, fecha, hash y estado del sello, sin contenido clínico.
8. **Olvido del PIN** = revocación del certificado y emisión de uno nuevo. Los documentos firmados antes siguen siendo verificables.

## Alternativas consideradas

| Opción | Pros | Contras |
|--------|------|---------|
| Solo PIN + bitácora | Lo más simple | No cumple la evidencia pedida por el jurídico |
| **CA interna + PIN + sello** ✅ | Fricción mínima para el médico (un PIN); evidencia criptográfica y temporal; control del centro | Hay que operar una CA; validez sujeta a la aceptación del jurídico |
| e.firma obligatoria en cada documento | Máximo valor probatorio | Lenta en consulta; los médicos olvidan la contraseña; manejo de archivos `.key` |
| Firma remota de un PSC comercial | Valor alto, sin CA propia | Costo por firma y dependencia de un tercero en cada consulta |

## Consecuencias

- ✅ El médico firma con un PIN en menos de 1 segundo.
- ✅ Cada documento queda con hash, certificado y sello de tiempo verificables por terceros.
- ⚠️ Costo variable de los sellos: por lote diario es prácticamente fijo; por documento escala con el volumen (~40k notas/año + recetas).
- ⚠️ Operar la CA: ceremonia documentada de la raíz, rotación de la intermedia, lista de revocación.
- 🔁 Si el jurídico no acepta la CA interna → se hace obligatoria la e.firma (punto 6) para notas y recetas, y la CA interna queda para documentos internos.
