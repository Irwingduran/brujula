import * as React from 'react'

/**
 * `true` si el sistema pide menos movimiento (`prefers-reduced-motion`).
 *
 * A diferencia de `useReducedMotion` de Motion, que lee la preferencia en el
 * primer render del navegador, éste arranca en `false` igual que el servidor
 * y se actualiza después de hidratar. Así lo que depende de él (una etiqueta,
 * un `aria-label`) no queda desfasado: React no corrige atributos distintos
 * entre el HTML del servidor y la hidratación. También sigue los cambios de
 * la preferencia mientras la página está abierta.
 */
export function useMenosMovimiento() {
  const [menos, setMenos] = React.useState(false)

  React.useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setMenos(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return menos
}
