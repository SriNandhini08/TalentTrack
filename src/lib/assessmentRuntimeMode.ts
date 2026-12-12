export function isLocalDevelopmentAccess(
  viteDevelopmentMode: boolean,
  applicationEnvironment: string | undefined,
): boolean {
  return viteDevelopmentMode
    && (applicationEnvironment === undefined || applicationEnvironment === 'development');
}
