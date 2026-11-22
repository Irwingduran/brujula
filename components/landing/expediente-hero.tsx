"use client"

import { useState } from "react"
import { Binoculars, ChatCircleDots, Compass, Paperclip } from "@phosphor-icons/react"
import { HERO, HERO_INSTRUMENTO } from "@/lib/landing-content"
import styles from "./hero.module.css"

/** Selección explícita: el expediente permanece quieto mientras se lee. */
export function ExpedienteHero() {
  const [indice, setIndice] = useState(0)
  const caso = HERO_INSTRUMENTO.casos[indice]

  return (
    <div className={styles.desk}>
      <div role="group" aria-label="Elegir un ejemplo de diagnóstico" className={styles.caseSelector}>
        {HERO_INSTRUMENTO.casos.map((ejemplo, i) => (
          <button
            key={ejemplo.id}
            type="button"
            aria-pressed={indice === i}
            aria-controls="hero-expediente"
            onClick={() => setIndice(i)}
          >
            {ejemplo.tema}
          </button>
        ))}
      </div>
      <p className={styles.caseCaption}>
        <Paperclip size={18} aria-hidden="true" />{HERO.expedienteLabel}
      </p>
      <div id="hero-expediente" aria-live="polite" aria-atomic="true">
        <div key={caso.id} className={styles.caseBody}>
          <div className={`${styles.document} ${styles.owner}`}>
            <p className={styles.source}>
              <ChatCircleDots size={18} aria-hidden="true" />{HERO_INSTRUMENTO.dentroLabel}
            </p>
            <blockquote>«{caso.dentro}»</blockquote>
          </div>
          <div className={`${styles.document} ${styles.observation}`}>
            <p className={styles.source}>
              <Binoculars size={18} aria-hidden="true" />{HERO_INSTRUMENTO.fueraLabel}
            </p>
            <p className={styles.observedText}><mark>{caso.fuera}</mark></p>
          </div>
          <div className={styles.connector} aria-hidden="true"><span>{HERO.conexionLabel}</span></div>
          <div className={styles.verdict}>
            <p className={styles.verdictLabel}>
              <Compass size={18} aria-hidden="true" />{HERO.prioridadLabel}
            </p>
            <h2>{caso.rumbo}</h2>
            <p className={styles.recommendation}>{caso.primero}</p>
            <div className={styles.notYet}>
              <p>{HERO.todaviaNoLabel}</p>
              <p className={styles.deferred}>{caso.no.tachado}</p>
              <p className={styles.reason}>{caso.no.razon}</p>
            </div>
          </div>
        </div>
      </div>
      <p className={styles.exampleNote}>{HERO_INSTRUMENTO.disclaimer}</p>
    </div>
  )
}
