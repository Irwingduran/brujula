// QA-008 — Acceso de sólo prueba a la base local, para verificar lo que guardó la app.
import { PrismaClient } from "@prisma/client"
import { URL_BASE, verificarQueNoEsProduccion } from "./entorno.mjs"

verificarQueNoEsProduccion(URL_BASE)
export const base = new PrismaClient({ datasourceUrl: URL_BASE })
