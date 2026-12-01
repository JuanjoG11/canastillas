# Control de Canastillas TYM — Fase 1

**TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S.** · NIT 900.973.932-9  
Operación de canastillas línea Alpina · Versión 1

---

## Qué hace esta versión

La Fase 1 sienta las bases del modelo completo:

- **Login por cédula + PIN** con roles desde la base de datos (ya no es usuario/contraseña hardcodeado)
- **Menú dinámico por rol**: cada usuario ve solo las secciones que le corresponden
- **Modelo de BD completo** (19 tablas) siguiendo exactamente la cadena de custodia descrita en la guía
- **Pantalla de Configuración** funcional: usuarios, valores de cobro, tabla zona→tipo, vehículos, textos de actas, parámetros
- **Importación de Separación Amigable** (Excel): lee la hoja INFORMACION, agrupa por `batch`, valida columnas y duplicados, crea `programacion_zona`

---

## Puesta en marcha

### 1. Crear el schema en Supabase

Ir al **SQL Editor** de tu proyecto Supabase y ejecutar el contenido de:

```
fase1_schema_completo.sql
```

Esto crea las 19 tablas, índices, parámetros iniciales y 12 usuarios de prueba (todos con PIN `1234`).

### 2. Usuarios de prueba

| Cédula     | Nombre              | Roles                                    | PIN  |
|------------|---------------------|------------------------------------------|------|
| 1000000001 | ADMIN SISTEMA       | administrador                            | 1234 |
| 1000000002 | JUAN FACTURADOR     | facturador                               | 1234 |
| 1000000003 | PEDRO DESPACHADOR   | despachador                              | 1234 |
| 1000000004 | CARLOS AUX DESPACHO | aux_despacho                             | 1234 |
| 1000000005 | LUIS AUX ENTREGA    | aux_entrega                              | 1234 |
| 1000000006 | MIGUEL AUX RECIBO   | aux_recibo                               | 1234 |
| 1000000007 | JORGE LIDER DESCARGUE | lider_descargue                        | 1234 |
| 1000000008 | ANDREA LIDER COMERCIAL | lider_comercial                       | 1234 |
| 1000000009 | DIANA JEFE LOGISTICO | jefe_logistico                          | 1234 |
| 1000000010 | ROSA GESTION HUMANA | gestion_humana                           | 1234 |
| 1000000011 | MARIO MULTIROL      | despachador + aux_despacho               | 1234 |
| 1000000099 | ERIKA ADMIN         | administrador + jefe_logistico + lider_proceso | 1234 |

Cambiar los PINs desde **Configuración → Usuarios → Editar** antes de producción.

### 3. Desplegar

La app es HTML/JS estático. Funciona en Vercel, Netlify o cualquier hosting de archivos estáticos.

```
vercel --prod
```

O simplemente subir la carpeta `canastas-app/`.

---

## Estructura de archivos (Fase 1)

```
canastas-app/
  index.html          ← Estructura completa con todas las secciones
  css/style.css       ← Sistema de diseño tablet-first + estilos Fase 1
  js/
    auth.js           ← Login cédula+PIN, roles, menú dinámico
    db.js             ← CRUD: usuarios, tipos, valores, zonas, vehículos, parámetros
    ui.js             ← Helpers: toast, modal, drawer, spinner
    ui-config.js      ← Pantalla de Configuración (todas las pestañas)
    firma.js          ← Pad de firma táctil (listo para Fase 3)
    app.js            ← Controlador: login, navegación, dashboard, importación

fase1_schema_completo.sql   ← Schema completo para Supabase
```

---

## Roles y lo que ven

| Rol | Secciones visibles |
|---|---|
| facturador | Dashboard, Importar programación |
| despachador | Dashboard, Zonas del día |
| aux_despacho | Dashboard, Cargue |
| aux_entrega | Dashboard, Mis actas |
| aux_recibo | Dashboard, Recibo y cuadre |
| lider_descargue | Dashboard, Mula Alpina |
| lider_comercial | Dashboard, Clientes |
| jefe_logistico | Dashboard + todo operativo |
| gestion_humana | Dashboard, Nómina, Informes |
| administrador | Todo, incluida Configuración |
| lider_proceso | Dashboard, Informes |

Un usuario puede tener varios roles (la app hace la unión de secciones permitidas).

---

## Tipos de canastilla y valores iniciales

| Tipo | Dueño | Valor cobro |
|---|---|---|
| Grande | Alpina | $15.000 |
| Mediana | Alpina | $13.000 |
| Pequeña | TYM | $12.000 |

Configurables desde **Configuración → Valores** sin tocar código.

---

## Qué viene en Fase 2

- Verificación de arrumes: flujo Programada → Con novedad → Liberada
- Tablero de zonas del día para el despachador
- Integración completa Excel Separación Amigable → `programacion_zona`

Ver la guía completa en `Guía_desarrollo_TYM.md`.

---

## Reglas de negocio implementadas en esta fase

- R1–R3 (verificación): estructura de BD lista, flujo UI en Fase 2
- Valores configurables con historial (R10): implementado
- Textos de actas editables desde configuración (sección 6): implementado
- Reparto de faltante entre auxiliares configurable (R11): parámetro en BD
- Tabla zona→tipo configurable: implementada

---

**Versión**: 1.0 (Fase 1)  
**Fecha**: Diciembre 2026
