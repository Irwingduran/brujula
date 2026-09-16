/**
 * Página de citas de Google Calendar donde la persona agenda la sesión por sí
 * misma (Calendar → Crear → Horario de citas → Compartir). La cita, el Meet y
 * la invitación los genera Google; la app sólo la muestra y registra que se
 * abrió (ver solicitar-llamada/route.ts).
 *
 * Debe ser la URL larga (calendar.google.com/calendar/appointments/schedules/…),
 * la misma que aparece en Compartir → Sitio web. La corta (calendar.app.google/…)
 * responde con X-Frame-Options: SAMEORIGIN y el navegador se niega a
 * incrustarla. Sin esta variable el modal vuelve a pedir la disponibilidad en
 * texto libre y el correo invita a responder, como antes.
 */
export const AGENDA_URL = (process.env.NEXT_PUBLIC_AGENDA_URL ?? "").trim() || null

/** Variante incrustable (`gv=true`): sin la cabecera de Google Calendar. */
export function agendaEmbedUrl(url: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}gv=true`
}
