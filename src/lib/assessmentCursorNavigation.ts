export function persistAssessmentCursor(
  isCurrent: () => boolean,
  persist: () => boolean,
  commit: () => void,
): boolean {
  if (!isCurrent() || !persist() || !isCurrent()) return false;
  commit();
  return true;
}
