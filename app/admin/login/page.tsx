import { redirect } from "next/navigation"
import { obtenerSesionAdminVigente } from "@/lib/auth/require-admin"
import { LoginForm } from "./login-form"

// M-1 — Esta página es de servidor a propósito. El middleware no puede saber
// si un token sigue sirviendo (no consulta la base), así que cuando él sacaba
// del login a cualquiera con cookie firmada, un usuario desactivado quedaba
// atrapado: el panel lo mandaba al login y el login lo mandaba al panel.
//
// Aquí sí se puede preguntar: solo se va al panel quien tiene sesión VIGENTE.
// Con una cookie vieja se muestra el formulario, que es lo que necesita.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ motivo?: string }>
}) {
  const sesion = await obtenerSesionAdminVigente()
  if (sesion) redirect("/admin")

  // El texto es fijo: nunca se refleja en pantalla lo que venga en la URL.
  const { motivo } = await searchParams
  const aviso =
    motivo === "sesion-revocada"
      ? "Tu sesión ya no es válida. Entra de nuevo o avisa al administrador."
      : undefined

  return <LoginForm aviso={aviso} />
}
