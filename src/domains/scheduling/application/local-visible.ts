/**
 * Decide qué local muestra el tablero de horarios. El `localId` de la URL solo
 * se acepta si está entre los locales que el usuario puede ver (todos los de su
 * empresa si es ADMIN, los suyos si es MANAGER); si no, se usa el primero.
 * Sin esto, cambiar `?localId=` enseñaba locales de otro manager o de otra
 * empresa (LT-01, LT-07).
 */
export function resolverLocalVisible(
  localesVisibles: { id: string }[],
  solicitado: string | undefined,
): string | undefined {
  if (solicitado && localesVisibles.some((local) => local.id === solicitado)) {
    return solicitado;
  }
  return localesVisibles[0]?.id;
}
