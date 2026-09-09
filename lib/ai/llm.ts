import type OpenAI from "openai"

/**
 * Modelos de OpenAI usados por la app, configurables por entorno para poder
 * cambiarlos (o revertirlos) sin desplegar código.
 *
 *   DIAGNOSTICO_MODEL        modelo principal: pipeline v2, preguntas, diagnóstico, briefing, extensión
 *   DIAGNOSTICO_MODEL_LIGHT  modelo barato: pain points, análisis de sitio
 *   DIAGNOSTICO_REASONING    esfuerzo de razonamiento para modelos gpt-5.x (default "low")
 */
export const LLM_MODEL = process.env.DIAGNOSTICO_MODEL || "gpt-5.6-luna"
export const LLM_MODEL_LIGHT = process.env.DIAGNOSTICO_MODEL_LIGHT || "gpt-4o-mini"
const REASONING_EFFORT = (process.env.DIAGNOSTICO_REASONING || "low") as OpenAI.Chat.ChatCompletionCreateParams["reasoning_effort"]

/** gpt-5.x y o-series razonan antes de responder: rechazan `max_tokens` y `temperature` distinta al default. */
export function isReasoningModel(model: string): boolean {
  return /^(gpt-5|o\d)/i.test(model)
}

type CompletionOptions = {
  maxTokens: number
  temperature?: number
}

/**
 * Parámetros de `chat.completions.create` correctos para el modelo indicado.
 * Con modelos de razonamiento los tokens de pensamiento cuentan dentro del
 * límite de salida, así que se amplía para no truncar el JSON.
 */
export function completionParams(
  model: string,
  { maxTokens, temperature }: CompletionOptions,
): Pick<OpenAI.Chat.ChatCompletionCreateParams, "model" | "max_tokens" | "max_completion_tokens" | "temperature" | "reasoning_effort"> {
  if (isReasoningModel(model)) {
    return {
      model,
      max_completion_tokens: Math.max(maxTokens * 3, 3000),
      reasoning_effort: REASONING_EFFORT,
    }
  }
  return {
    model,
    max_completion_tokens: maxTokens,
    ...(temperature !== undefined ? { temperature } : {}),
  }
}
