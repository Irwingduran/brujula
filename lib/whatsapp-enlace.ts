/**
 * BUG-023 — Enlace para escribirle al lead desde el WhatsApp del admin.
 *
 * Antes el panel enviaba por la API de Meta un texto libre que mostraba el
 * score y la etiqueta comercial, y que WhatsApp rechaza fuera de las 24 horas
 * siguientes a un mensaje del lead. Ahora el admin abre su propio WhatsApp con
 * el mensaje escrito, lo revisa y lo envía él. Nada interno va en el texto.
 */

// wa.me exige el número internacional sólo con dígitos. Los teléfonos se
// guardan tal como los escribe la persona («+52 55 1234 5678», «5512345678»).
export function normalizarTelefonoMx(telefono: string): string | null {
  const digitos = telefono.replace(/\D/g, "")
  if (digitos.length === 10) return `52${digitos}`
  if (digitos.length === 12 && digitos.startsWith("52")) return digitos
  if (digitos.length === 13 && digitos.startsWith("521")) return `52${digitos.slice(3)}`
  if (digitos.length >= 11 && digitos.length <= 15) return digitos
  return null
}

export function mensajeWhatsApp(nombre: string, urlResultado: string): string {
  const primerNombre = nombre.trim().split(/\s+/)[0] || ""
  return [
    `Hola ${primerNombre}, soy Irwing, de Brújula.`,
    `Te escribo por el diagnóstico que hiciste. Aquí lo tienes completo: ${urlResultado}`,
    "¿Te gustaría que lo revisemos juntos en una llamada de 20 minutos?",
  ].join("\n\n")
}

export function enlaceWhatsApp(telefono: string, nombre: string, urlResultado: string): string | null {
  const numero = normalizarTelefonoMx(telefono)
  if (!numero) return null
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensajeWhatsApp(nombre, urlResultado))}`
}
