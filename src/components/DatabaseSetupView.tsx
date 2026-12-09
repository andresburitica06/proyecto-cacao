/**
 * Vista administrativa para verificar la conexión entre el frontend, la API y la base de datos MySQL.
 * Muestra el estado de configuración actual y una guía paso a paso para activar el backend.
 */
import React, { useState } from 'react';
import { Database, ServerCog, ShieldCheck, CheckCircle2, CircleAlert, RefreshCw } from 'lucide-react';
import { apiBaseUrl, backendConfigured, checkApiHealth } from '../services/api';

export const DatabaseSetupView: React.FC = () => {
  // Indica si se está ejecutando la comprobación del endpoint /health de la API
  const [checking, setChecking] = useState(false);
  // Almacena el resultado de la última verificación de conectividad
  const [result, setResult] = useState<{ connected: boolean; message: string } | null>(null);

  // Consulta el estado de salud de la API configurada y actualiza el resultado en pantalla
  const verifyConnection = async () => {
    setChecking(true);
    setResult(await checkApiHealth());
    setChecking(false);
  };

  return (
    <div className="space-y-5 pb-12 animate-fadeIn">
      {/* Encabezado informativo exclusivo del administrador */}
      <div className="bg-gradient-to-br from-[#241208] via-[#2F180B] to-[#3B2010] rounded-2xl p-5 sm:p-6 border border-[#C99546]/45 text-[#FAF2E6] shadow-[0_12px_30px_-12px_rgba(18,9,3,0.6)]">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAB964]/15 border border-[#EAB964]/40 text-[#F6CC78] shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <span className="inline-flex items-center bg-[#EAB964]/20 border border-[#EAB964]/40 text-[#F6CC78] font-bold text-[11px] px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Infraestructura
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold font-serif text-[#FCF5EA]">
              Conexión de base de datos
            </h2>
            <p className="text-[#E2CEB3] text-xs sm:text-sm">
              Panel exclusivo del administrador. La aplicación se conecta a una API segura, no directamente a MySQL.
            </p>
          </div>
        </div>
      </div>

      {/* Tarjeta de estado de la API y botón para probar conexión */}
      <div
        className={`rounded-2xl border p-5 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] ${
          backendConfigured
            ? 'bg-[#F2F7F3]/96 border-[#CFE3D4]'
            : 'bg-[#FDF6E9]/96 border-[#E5C891]'
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                backendConfigured ? 'bg-[#DCECE1] text-[#1F5E3B]' : 'bg-[#F1DFBA] text-[#785118]'
              }`}
            >
              <ServerCog className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-[#241208]">Estado de la API</h3>
              <p className="text-xs sm:text-sm font-medium text-[#5E4735] mt-0.5 break-all">
                {backendConfigured ? `URL configurada: ${apiBaseUrl}` : 'Aún no hay una URL de API configurada.'}
              </p>
            </div>
          </div>
          {backendConfigured ? (
            <CheckCircle2 className="w-6 h-6 text-[#224A2C] shrink-0" />
          ) : (
            <CircleAlert className="w-6 h-6 text-[#9A6315] shrink-0" />
          )}
        </div>

        <button
          type="button"
          onClick={verifyConnection}
          disabled={checking}
          className="mt-4 px-4 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] disabled:bg-[#C6BEB2] text-white font-bold text-xs sm:text-sm flex gap-2 items-center cursor-pointer transition-colors shadow-2xs"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Verificando...' : 'Comprobar API'}
        </button>

        {result && (
          <p
            role="status"
            className={`mt-3 text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-xl border ${
              result.connected
                ? 'bg-[#EEF6F0] border-[#B5D4BE] text-[#165130]'
                : 'bg-[#FDF2F1] border-[#E7B5B0] text-[#8A2922]'
            }`}
          >
            {result.message}
          </p>
        )}
      </div>

      {/* Guía paso a paso para poner en marcha MySQL y el servidor backend */}
      <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] space-y-4">
        <h3 className="font-bold font-serif text-lg sm:text-xl text-[#241208] flex gap-2 items-center border-b border-[#EDE2D0] pb-3">
          <ShieldCheck className="w-5 h-5 text-[#224A2C] shrink-0" />
          Pasos para activar la base de datos
        </h3>
        <ol className="list-decimal ml-5 space-y-2.5 text-sm text-[#4D3624] font-medium">
          <li>
            Crear la base ejecutando{' '}
            <code className="px-1.5 py-0.5 rounded-md bg-white border border-[#E5D7C3] font-bold text-[#241208] text-xs">
              database/schema_appcacao_desde_cero.sql
            </code>{' '}
            en MySQL.
          </li>
          <li>
            Crear el backend con rutas de autenticación, fincas, inventario, cosechas, ventas y caja.
          </li>
          <li>
            Configurar en{' '}
            <code className="px-1.5 py-0.5 rounded-md bg-white border border-[#E5D7C3] font-bold text-[#241208] text-xs">
              .env
            </code>
            :{' '}
            <code className="px-1.5 py-0.5 rounded-md bg-white border border-[#E5D7C3] font-bold text-[#241208] text-xs">
              VITE_API_URL=http://localhost:3001/api
            </code>
            .
          </li>
          <li>
            Implementar en la API el endpoint{' '}
            <code className="px-1.5 py-0.5 rounded-md bg-white border border-[#E5D7C3] font-bold text-[#241208] text-xs">
              GET /health
            </code>{' '}
            y pulsar “Comprobar API”.
          </li>
          <li>
            Migrar los datos de ejemplo y reemplazar progresivamente el almacenamiento local.
          </li>
        </ol>
      </div>
    </div>
  );
};
