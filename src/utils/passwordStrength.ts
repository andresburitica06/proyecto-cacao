export type PasswordStrengthLevel = 'debil' | 'medio' | 'seguro';

export interface PasswordStrengthResult {
  level: PasswordStrengthLevel;
  label: string;
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasSpecial: boolean;
  isAcceptable: boolean;
}

export const WEAK_PASSWORD_MESSAGE =
  'Tu contraseña es débil e insegura. Pon otra con mínimo 8 caracteres y al menos una mayúscula.';

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);
  const isAcceptable = hasMinLength && hasUppercase;

  if (!isAcceptable) {
    return { level: 'debil', label: 'Débil', hasMinLength, hasUppercase, hasSpecial, isAcceptable: false };
  }
  if (hasSpecial) {
    return { level: 'seguro', label: 'Seguro', hasMinLength, hasUppercase, hasSpecial, isAcceptable: true };
  }
  return { level: 'medio', label: 'Medio', hasMinLength, hasUppercase, hasSpecial, isAcceptable: true };
}
