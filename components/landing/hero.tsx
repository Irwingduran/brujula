import { Check } from "@phosphor-icons/react/dist/ssr"
import { COMO_FUNCIONA, DIAGNOSTIC_PATH, HERO, RECIBES } from "@/lib/landing-content"
import { BotonPrincipal } from "./boton-principal"
import { ExpedienteHero } from "./expediente-hero"
import styles from "./hero.module.css"

/** El titular y el primer expediente se leen también sin JavaScript. */
export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-titulo">
      <div className={styles.container}>
        <p className={styles.eyebrow}>{HERO.badge}</p>
        <div className={styles.composition}>
          <div className={styles.intro}>
            <h1 id="hero-titulo" className={styles.title}>
              <span>{HERO.headline.prefix}</span>{" "}
              <span>{HERO.headline.verb} <em>{HERO.headline.highlight}</em></span>{" "}
              <span>{HERO.headline.connection}</span>{" "}
              <span>{HERO.headline.suffix}</span>
            </h1>
            <p className={styles.subtitle}>
              {HERO.subtitle}{" "}<strong>{HERO.subtitleHighlight}</strong>
            </p>
            <div className={styles.actions}>
              <BotonPrincipal href={DIAGNOSTIC_PATH} className={styles.primaryCta}>
                {HERO.primaryCta}
              </BotonPrincipal>
              <a href={`#${RECIBES.id}`} className={styles.secondaryCta}>{HERO.secondaryCta}</a>
            </div>
            <ul className={styles.assurances}>
              {COMO_FUNCIONA.gratis.map((garantia) => (
                <li key={garantia}>
                  <Check size={15} weight="bold" aria-hidden="true" />{garantia}
                </li>
              ))}
            </ul>
          </div>
          <ExpedienteHero />
        </div>
        <p className={styles.signature}>
          {HERO.cierre.map((parte) => <span key={parte}>{parte}</span>)}
        </p>
      </div>
    </section>
  )
}
