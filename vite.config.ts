import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig,loadEnv,type ViteDevServer,type PreviewServer} from 'vite';
import {feed} from './api/linkedin.mjs';

export default defineConfig(({mode}) => {
  const env=loadEnv(mode,process.cwd(),'LINKEDIN_');
  function register(server:ViteDevServer|PreviewServer){
    server.middlewares.use('/api/linkedin',(req,res)=>{void feed(req,res,env)});
  }
  return {
    plugins: [react(), tailwindcss(),{name:'linkedin-feed',configureServer:register,configurePreviewServer:register}],
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
