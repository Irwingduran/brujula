> **Derivado del código en `f92d479`; pendiente de revisión del dueño.** Este
> documento se escribió leyendo la implementación, no al revés: si algo no
> coincide, gana el código y hay que corregir aquí.

# Visita por fuera (Kioto)

Kioto mira un negocio como lo vería un cliente que lo busca en internet: su
ficha en Maps, sus reseñas, si tiene sitio o WhatsApp, si se le puede pedir
algo. Devuelve lo que vio, con evidencia, y por defecto **no** toca el resultado que
ve el negocio: eso lo decide el dueño al aprobar la visita. La excepción es
`AGENTE_VISITAS_AUTOMATICAS=1`, que la aprueba sola; y ni así cuando la
confianza del negocio encontrado es «baja» o no quedó ningún criterio con
evidencia.

Son dos caminos independientes:

- **De ida** (Brújula → Kioto): un webhook con el encargo.
- **De vuelta** (Kioto → Brújula): dos rutas HTTP autenticadas con un Bearer.

## 1. Encargo

Lo arma `lib/visitas/agente.ts`. Se dispara al salir del paso 1 del wizard,
cuando ya hay nombre de negocio y ciudad, y también a mano desde
`/admin/visitas`. Una visita por sesión: volver al paso 1 y cambiar datos no
crea otra.

Sin `AGENTE_WEBHOOK_URL` el módulo **no hace nada**: no crea filas ni manda
nada, y el wizard sale igual. Si el webhook falla, la visita queda `pendiente` con el intento contado. El
tope son **3 intentos contando el primero**, y el cron diario (09:00 UTC) los
reintenta; ese mismo cron también retoma las visitas `en_curso` que pasaron su
límite de minutos sin devolver resultado.

Tampoco se encarga una visita si ya hay una viva o aprobada del mismo dominio,
o del mismo nombre y ciudad —las `rechazada` y `fallida` no cuentan, ahí sí
conviene reintentar— ni cuando la sesión viene marcada como prueba (`qa=1`).

`POST` al webhook, con `Authorization: Bearer <AGENTE_WEBHOOK_KEY>` si esa
variable está puesta, y 8 segundos de tiempo de espera:

```json
{
  "id": "<id de la visita>",
  "negocio": "Panadería de ejemplo",
  "ciudad": "Monterrey",
  "vende": "pan dulce y pasteles",
  "giro": "alimentos",
  "url": "https://example.com",
  "red": null,
  "limite_minutos": 10
}
```

`vende`, `giro`, `url` y `red` pueden ir en `null`. `limite_minutos`
es cuánto tiempo tiene Kioto para la visita (`AGENTE_LIMITE_MINUTOS`, 10 por
defecto).

## 2. Resultado

El esquema está en `lib/visitas/agente-resultado.ts` y la ruta en
`app/api/agente/visitas/[id]/resultado/route.ts`.

```
POST /api/agente/visitas/{id}/resultado
Authorization: Bearer <AGENTE_VISITAS_TOKEN>
Content-Type: application/json
```

```json
{
  "estado": "lista",
  "duracion_s": 420,
  "negocio_encontrado": {
    "nombre": "Panadería de ejemplo",
    "maps_url": "https://maps.google.com/?cid=000",
    "direccion": "Calle de ejemplo 123",
    "confianza": "alta",
    "municipio": "Monterrey",
    "colonia": "Centro",
    "telefonos": ["8100000000"],
    "tienda_terceros": []
  },
  "criterios": {
    "m_ficha": { "opcion": 1, "evidencia": { "url": "https://maps.google.com/?cid=000", "captura": null, "nota": null } }
  },
  "competidor": "Otra panadería de ejemplo",
  "mensaje": "No probado",
  "notas": "Instagram pide iniciar sesión.",
  "errores": []
}
```

Campos:

| Campo | Qué es |
| --- | --- |
| `estado` | `lista` o `fallida`. Obligatorio. |
| `duracion_s` | Entero de 0 a 86 400. Opcional. |
| `negocio_encontrado` | Qué negocio se revisó. `confianza` es `alta`, `media` o `baja`. Opcional, pero sin él casi no hay qué guardar. |
| `criterios` | Un objeto por criterio revisado: `opcion` (entero de 0 a 20) y su `evidencia`. Los ids válidos están en `lib/visitas/items.ts`. |
| `competidor` | Texto de hasta 200. Opcional. |
| `mensaje` | Qué pasó al intentar escribirle. Debe ser una de las etiquetas de `VISITA_MENSAJE`; cualquier otra cosa se guarda como «No probado». |
| `notas` | Texto libre de hasta 5 000. Lo que no cupo en los criterios. |
| `errores` | Hasta 50 cadenas de 500: qué no se pudo revisar y por qué. |

**Brújula depura antes de guardar, y no confía en que el agente cumpla las
reglas**: un criterio sin evidencia se descarta, un índice fuera de la lista se
descarta, el criterio `c_stand` se ignora, y lo que no venga cuenta como «no
revisado». Lo descartado se devuelve en la respuesta, para que Kioto sepa qué
no se tomó.

El cuerpo crudo se guarda tal cual en `resultado_raw`, y aparte lo depurado.
En fase sombra la visita queda `lista` y **no toca el resultado público**
hasta que el dueño la apruebe.

Códigos:

| Código | Cuándo |
| --- | --- |
| 200 | Guardado. La respuesta dice qué se descartó. |
| 401 | Falta el Bearer, o no coincide. |
| 404 | La visita no existe. |
| 409 | Ya tenía resultado: se conserva el primero. |
| 422 | El cuerpo no es JSON, o no pasa el esquema (con hasta 20 detalles). |
| 429 | Demasiadas solicitudes. Respeta `Retry-After`. |

## 3. Capturas

`app/api/agente/visitas/[id]/capturas/route.ts`. Una imagen por petición.

```
POST /api/agente/visitas/{id}/capturas
Authorization: Bearer <AGENTE_VISITAS_TOKEN>
Content-Type: multipart/form-data

archivo=<png|jpg|webp, máximo 2 MB>
criterio=<id del criterio>        # opcional
```

Devuelve la URL donde quedó guardada, para ponerla en `evidencia.captura` del
resultado. Máximo **40 capturas por visita**.

| Código | Cuándo |
| --- | --- |
| 200 | Subida. Devuelve la URL. |
| 401 | Falta el Bearer, o no coincide. |
| 404 | La visita no existe. |
| 422 | No es multipart, falta `archivo`, el tipo no se acepta, pasa de 2 MB, o ya hay 40. |
| 429 | Demasiadas solicitudes. |
| 502 | No se pudo guardar la imagen. |
| 503 | Las capturas no están configuradas. Manda `captura: null` y sigue. |

**Sobre el 429.** Hay dos frenos distintos. El primero es por IP y salta solo
ante abuso: cuenta únicamente los intentos **rechazados**, así que un Bearer
válido no gasta cupo por más que trabaje. El segundo es el cupo del agente
—Kioto tiene 60 lecturas y 120 escrituras por minuto— y hoy está en modo
`observar`: se anota en la bitácora y la petición pasa. Solo responde 429 con
`AGENTES_LIMITE_MODO=bloquear`.

## 4. Autenticación

`lib/visitas/agente-auth.ts`. El Bearer es `AGENTE_VISITAS_TOKEN`, propio de
Kioto y distinto del de Estocolmo, para que rotar uno no tire al otro.

Desde el núcleo de agentes, ese token es un **camino de transición**: lo que se
usa de aquí en adelante es una credencial emitida con
`pnpm agentes:emitir-token`, que se guarda como hash y concede solo los
permisos que lleve escritos. Las dos formas funcionan a la vez mientras dure la
transición; `pnpm agentes:estado-transicion` dice cuándo se puede vaciar la
variable.

Sin token configurado y sin credencial, **se rechaza todo**: las rutas no
existen para nadie hasta que se habiliten a propósito.

## 5. Aprobación

`lib/visitas/aprobar.ts`. El dueño decide en `/admin/visitas`:

- **Aprobar** materializa la visita como `VisitaExterna` (campaña
  `agente_v0`) y, si el lead no tenía ya una visita a mano, la vincula. A
  partir de ahí el resultado público, el correo y los prompts la leen por el
  camino de siempre.
- **Rechazar** la deja registrada y no toca nada de lo que ve el negocio.

Con `AGENTE_VISITAS_AUTOMATICAS=1` la aprobación es automática al llegar el
resultado. Apagado por defecto.

## 6. Variables

Solo los nombres; los valores van en `.env` y nunca en el repo. Las del
encargo y del token están en `.env.example`; las otras dos **no**, y se
describen aquí.

| Variable | Para qué |
| --- | --- |
| `AGENTE_WEBHOOK_URL` | A dónde se le encarga la visita. **Sin ella no se encarga nada.** |
| `AGENTE_WEBHOOK_KEY` | Bearer del camino de ida. Opcional. |
| `AGENTE_VISITAS_TOKEN` | Bearer del camino de vuelta. Lo genera Brújula y se le entrega a Kioto. |
| `AGENTE_LIMITE_MINUTOS` | Cuánto tiempo tiene para la visita. 10 por defecto. |
| `AGENTE_VISITAS_AUTOMATICAS` | Con `1`, aprobar sin revisión. Apagado por defecto. **No está en `.env.example`.** |
| `BLOB_READ_WRITE_TOKEN` | Donde se guardan las capturas. Sin él, las capturas responden 503. **No está en `.env.example`.** |
