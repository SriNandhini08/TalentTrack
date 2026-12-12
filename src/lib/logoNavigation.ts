export function getLogoTarget(
  pathname: string,
  role: 'student' | 'admin' | null,
): string {
  const isStudentTakingAssessment = role === 'student'
    && (pathname.startsWith('/assessment') || pathname.startsWith('/personality'));

  return isStudentTakingAssessment ? pathname : '/';
}
