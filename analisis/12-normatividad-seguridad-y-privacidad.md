# 12 · Normatividad, seguridad y privacidad

> ⚠️ Este documento es una guía técnica para el diseño del sistema, **no asesoría legal**. Antes de salir a producción, validar con el área jurídica del centro, su responsable sanitario y su contador.

## 1. Marco normativo aplicable (México)

| Norma / ley | Tema | Impacto en el sistema |
|-------------|------|-----------------------|
| **NOM-004-SSA3-2012** | Expediente clínico | Contenido mínimo de historia clínica y notas; datos del médico (nombre, cédula, firma); conservación ≥ 5 años; confidencialidad; las notas no se alteran |
| **NOM-024-SSA3-2012** | Sistemas de información de registro electrónico para la salud | Identificación de pacientes, catálogos estandarizados (CIE-10, CLUES), seguridad, bitácoras, intercambio de información, firma electrónica |
| **Ley General de Salud** (arts. 226 y relacionados) y su Reglamento de Insumos | Clasificación de medicamentos, venta con receta, controlados | Bloqueos de venta, libro de control, retención de recetas |
| **Acuerdo de antibióticos (COFEPRIS)** | Venta de antibióticos solo con receta, retención y registro | Registro de receta y reporte |
| **Suplemento para establecimientos dedicados a la venta y suministro de medicamentos (FEUM)** | Operación de farmacias | Control de inventario, caducidades, registros |
| **NOM-007-SSA3-2011** | Laboratorios clínicos | Trazabilidad de muestras, liberación de resultados por responsable, control de calidad |
| **NOM-017-SSA2-2012** | Vigilancia epidemiológica | Notificación de enfermedades |
| **NOM-035-SSA3-2012** | Información en salud | Reporte estadístico (si aplica) |
| **NOM-087-SEMARNAT-SSA1-2002** | RPBI (residuos biológico-infecciosos) | Bitácora de RPBI (opcional en el sistema) |
| **Ley Federal de Protección de Datos Personales en Posesión de los Particulares** (nueva ley publicada en 2025) | Datos personales; los datos de salud son **datos sensibles** | Aviso de privacidad, consentimiento **expreso y por escrito** para datos sensibles, derechos ARCO, medidas de seguridad, notificación de vulneraciones |
| **Código Fiscal / Resolución Miscelánea (SAT)** | CFDI 4.0 | Facturación electrónica, conservación de comprobantes |
| **NOM-151-SCFI-2016** | Conservación de mensajes de datos / constancias | Opcional: sello de tiempo para dar valor probatorio a documentos firmados |
| **Código de Comercio / Ley de Firma Electrónica Avanzada** | Firma electrónica | Validez de la firma electrónica de médicos y consentimientos |

📜 **Residencia de datos (requisito del cliente, v0.2)**: los datos clínicos y personales deben alojarse en **territorio mexicano** o con un proveedor con control claro y cumplimiento de la LFPDPPP. Decisión: desplegar solo en regiones de nube de México (Querétaro) y declarar a los proveedores (nube, WhatsApp/Meta, PAC, PSC, correo) como encargados en el aviso de privacidad. ⚠️ Los mensajes de WhatsApp pasan por la infraestructura de Meta: **nunca enviar datos clínicos por WhatsApp**, solo avisos y enlaces al portal autenticado.

📜 Desde 2025 el INAI fue extinguido y la autoridad garante de datos personales en el sector privado pasó a la administración pública federal; **confirmar la autoridad vigente y los requisitos del reglamento** al momento de implementar.

## 2. Protección de datos personales: requerimientos concretos

| ID | Requerimiento |
|----|---------------|
| SEG-01 | Aviso de privacidad integral visible y versionado; registro de aceptación por paciente (fecha, versión, medio) |
| SEG-02 | **Consentimiento expreso** para el tratamiento de datos sensibles de salud y, por separado, para fines secundarios (marketing, encuestas) |
| SEG-03 | Gestión de **derechos ARCO** (Acceso, Rectificación, Cancelación, Oposición): registro de solicitudes, plazos de respuesta, evidencia |
| SEG-04 | Cancelación ≠ borrado del expediente: el expediente se conserva el plazo legal; se bloquea el uso para otros fines |
| SEG-05 | Minimización: cada rol ve solo lo necesario (caja no ve diagnósticos; empresas con convenio no ven datos clínicos) |
| SEG-06 | Transferencias a terceros (aseguradoras, laboratorios de referencia) registradas y amparadas por el aviso |
| SEG-07 | Procedimiento de **notificación de vulneraciones de seguridad** |
| SEG-08 | Contratos de encargado con proveedores de nube, mensajería y PAC |
| SEG-09 | Anonimización / seudonimización para análisis estadístico y entrenamiento de modelos |

## 3. Seguridad de la información

### Identidad y acceso
- Contraseñas robustas, **2FA** para personal, bloqueo por intentos, expiración de sesión por inactividad.
- RBAC + restricción por sede + relación de atención (ver [02](02-actores-roles-y-permisos.md)).
- Acceso de emergencia con justificación y alerta.
- Revisión periódica de usuarios activos (bajas de personal = baja inmediata del usuario).

### Protección de datos
- TLS en todo el tráfico; HSTS.
- Cifrado en reposo de base de datos y respaldos; cifrado a nivel de campo para datos especialmente sensibles (VIH, salud mental, notas confidenciales) si se requiere.
- Archivos (estudios, documentos) en almacenamiento de objetos privado, servidos por **URL firmadas con expiración**.
- PDFs enviados al paciente: enlace con expiración o protegidos con contraseña (ej. fecha de nacimiento).
- Nunca enviar datos clínicos en el cuerpo de SMS/WhatsApp: solo enlaces al portal autenticado.

### Auditoría
- Bitácora **append-only** de: inicio/cierre de sesión, lectura de expedientes, creación/modificación/firma de documentos, cambios de precios, descuentos, cancelaciones, movimientos de inventario, cambios de permisos.
- Cada registro: usuario, rol, fecha/hora (UTC), IP/dispositivo, entidad, acción, valores anterior/nuevo.
- Protegida contra alteración (tabla sin UPDATE/DELETE, encadenamiento por hash opcional).

### Desarrollo seguro
- Revisión contra **OWASP Top 10** y OWASP ASVS nivel 2.
- Dependencias escaneadas (Dependabot / Snyk), secretos fuera del código.
- Ambientes separados (desarrollo, pruebas, producción); **nunca datos reales en desarrollo** (usar datos sintéticos).
- Pruebas de penetración antes de salir a producción y anualmente.

### Continuidad
- Respaldos cifrados, probados con restauración periódica.
- Plan de recuperación ante desastres documentado.
- Plan de contingencia ante caída del sistema (formatos impresos de emergencia, captura posterior).

## 4. Firma electrónica de documentos clínicos

Opciones, de menor a mayor robustez:

| Opción | Descripción | Valor probatorio | Complejidad |
|--------|-------------|------------------|:-----------:|
| A. Firma simple | Usuario autenticado + PIN de firma + registro en bitácora + hash del documento | Medio | Baja |
| B. Firma con sello de tiempo | A + constancia NOM-151 por un PSC | Alto | Media |
| C. e.firma (FIEL) del SAT | Firma criptográfica con el certificado del médico | Muy alto | Alta (manejo de .key/.cer) |

~~Recomendación v0.1: iniciar con A.~~

**Decisión v0.2**: el jurídico del cliente acepta *e.firma (FIEL)* o *firma simple con certificado digital* y pide evidencia fuerte (**hash + timestamp + certificado**). Por eso la opción A sola **no basta**. Se adopta:

| Componente | Implementación |
|------------|----------------|
| Certificado | **CA interna** del centro que emite un certificado X.509 por médico, pasante y responsable sanitario al darlos de alta |
| Llave privada | Generada y guardada **cifrada en el servidor**, envuelta con una llave maestra del gestor de llaves de la nube (KMS / Key Vault); se desbloquea con el **PIN de firma** del usuario en cada firma |
| Contenido firmado | Representación canónica del documento (JSON canónico + PDF generado) → **SHA-256** → firma (CMS/PKCS#7 o JWS) |
| Sello de tiempo | **RFC 3161** de una TSA y/o **constancia NOM-151** de un PSC acreditado. Por documento o por lote diario (árbol de Merkle); decisión según costo y validación jurídica (P-03) |
| Verificación | Endpoint y QR en el PDF para verificar firma, certificado y sello |
| e.firma (opcional) | Firma en el navegador con la FIEL del médico (la llave `.key` nunca sale de su equipo), para quien la prefiera o para documentos que la exijan |
| Co-firma | Las notas de pasantes llevan dos firmas: la del pasante y la del titular |

⚠️ Validar con jurídico que la CA interna + sello NOM-151 cumple su criterio de "firma simple con certificado".
