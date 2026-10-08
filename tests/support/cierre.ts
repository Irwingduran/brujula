// QA-008 — Por si el servidor de pruebas muere sin limpiar: apaga y borra la base.
import { apagarBase } from "./entorno.mjs"

export default function cierre() {
  apagarBase()
}
