import OpenAI from "openai"

/**
 * Proveedor de los modelos de chat.
 *
 * Con `OPEN_ROUTER_KEY` definida la app habla con OpenRouter, que expone la
 * misma API de chat que OpenAI, así que el SDK no cambia: sólo la llave y la
 * dirección. Sin esa llave sigue hablando con OpenAI, como hasta ahora.
 *
 * En OpenRouter los modelos se nombran `proveedor/modelo`
 * (`openai/gpt-5.6-luna`), así que al cambiar de proveedor hay que fijar
 * `DIAGNOSTICO_MODEL` y `DIAGNOSTICO_MODEL_LIGHT`; los valores por defecto de
 * `lib/ai/llm.ts` son nombres de OpenAI y ahí darían 404.
 *
 * Los embeddings del RAG NO pasan por aquí: OpenRouter no sirve ese endpoint y
 * los chunks guardados son de `text-embedding-3-small` a 1536 dimensiones, así
 * que cambiarlos obliga a migrar la columna y reindexar (ver
 * `lib/rag/embeddings.ts`).
 */
const OPENROUTER_BASE_URL =
  (process.env.OPENROUTER_BASE_URL ?? "").trim() || "https://openrouter.ai/api/v1"

/** Hay con quién hablar: OpenRouter o, en su defecto, OpenAI. */
export function hayProveedorLLM(): boolean {
  return Boolean(process.env.OPEN_ROUTER_KEY?.trim() || process.env.OPENAI_API_KEY?.trim())
}

/** Cliente de chat del proveedor configurado. */
export function nuevoClienteLLM(): OpenAI {
  const openRouter = process.env.OPEN_ROUTER_KEY?.trim()
  if (openRouter) {
    return new OpenAI({ apiKey: openRouter, baseURL: OPENROUTER_BASE_URL })
  }
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
}
