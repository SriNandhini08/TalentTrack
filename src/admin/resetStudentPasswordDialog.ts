import type { StudentOperationalRecord } from './types';

export interface ResetStudentPasswordDialogState {
  target: StudentOperationalRecord | null;
  temporaryPassword: string | null;
  error: string | null;
  isSubmitting: boolean;
  copied: boolean;
}

export type ResetStudentPasswordDialogAction =
  | { type: 'open'; target: StudentOperationalRecord }
  | { type: 'submitting' }
  | { type: 'succeeded'; temporaryPassword: string }
  | { type: 'failed'; error: string }
  | { type: 'copied' }
  | { type: 'close' };

export const initialResetStudentPasswordDialogState: ResetStudentPasswordDialogState = {
  target: null,
  temporaryPassword: null,
  error: null,
  isSubmitting: false,
  copied: false,
};

export function resetStudentPasswordDialogReducer(
  state: ResetStudentPasswordDialogState,
  action: ResetStudentPasswordDialogAction,
): ResetStudentPasswordDialogState {
  switch (action.type) {
    case 'open':
      return { ...initialResetStudentPasswordDialogState, target: action.target };
    case 'submitting':
      return { ...state, error: null, isSubmitting: true };
    case 'succeeded':
      return { ...state, temporaryPassword: action.temporaryPassword, isSubmitting: false };
    case 'failed':
      return { ...state, error: action.error, isSubmitting: false };
    case 'copied':
      return { ...state, copied: true, error: null };
    case 'close':
      return initialResetStudentPasswordDialogState;
  }
}
