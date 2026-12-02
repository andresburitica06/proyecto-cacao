import React from 'react';
import { Check, Circle } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

interface PasswordStrengthMeterProps {
  password: string;
}

const levelStyles = {
  debil: { text: 'text-rose-700', bar: 'bg-rose-500', bars: 1 },
  medio: { text: 'text-amber-700', bar: 'bg-amber-500', bars: 2 },
  seguro: { text: 'text-emerald-700', bar: 'bg-emerald-600', bars: 3 },
} as const;

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({ password }) => {
  const strength = evaluatePasswordStrength(password);
  const style = levelStyles[strength.level];
  const hasInput = password.length > 0;

  const rules = [
    { ok: strength.hasMinLength, text: 'Mínimo 8 caracteres' },
    { ok: strength.hasUppercase, text: 'Al menos una mayúscula (A-Z)' },
    { ok: strength.hasSpecial, text: 'Un carácter especial (!@#$) — opcional para Seguro' },
  ];

  return (
    <div className="mt-2 rounded-xl border border-[#E6DDD0] bg-[#FAF6F0] px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="text-[#5C4A38]">Seguridad de la contraseña</span>
        <span className={hasInput ? style.text : 'text-[#8E7C6B]'}>
          {hasInput ? strength.label : 'Sin ingresar'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              hasInput && step <= style.bars ? style.bar : 'bg-[#E5DACB]'
            }`}
          />
        ))}
      </div>

      <ul className="space-y-1 text-[11px] font-medium">
        {rules.map((rule) => (
          <li
            key={rule.text}
            className={`flex items-center gap-1.5 ${rule.ok ? 'text-emerald-800' : 'text-[#6B5744]'}`}
          >
            {rule.ok ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <Circle className="w-3 h-3 text-[#B6A592] shrink-0" />
            )}
            <span>{rule.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
