/**
 * Configuración de Vite para el proyecto frontend.
 * Registra los plugins de React y Tailwind CSS, y ajusta el comportamiento de recarga en caliente (HMR).
 */
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

const apiProxy = {
  '/api': {
    target: `http://127.0.0.1:${process.env.PORT || 3001}`,
    changeOrigin: true,
  },
};

export default {
  // Plugins activos: soporte para React y compilación de Tailwind CSS
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    strictPort: true,
    // Permite desactivar HMR y el observador de archivos mediante la variable de entorno DISABLE_HMR
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
};
