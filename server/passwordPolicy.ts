export const WEAK_PASSWORD_MESSAGE =
  'La contraseña es débil e insegura. Usa mínimo 8 caracteres y al menos una mayúscula.';

export const isPasswordAcceptable = (password: unknown): password is string =>
  typeof password === 'string' && password.length >= 8 && /[A-Z]/.test(password);
