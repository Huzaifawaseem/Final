import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function firestoreBootPrefetchPlugin(): Plugin {
  return {
    name: 'firestore-boot-prefetch',
    transformIndexHtml(html) {
      try {
        const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (!cfg?.projectId || !cfg?.firestoreDatabaseId || !cfg?.apiKey) {
          return html;
        }
        const base = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
        const keyParam = `?key=${encodeURIComponent(cfg.apiKey)}`;
        const inlineScript = `<script>
(function(){
  try {
    var base=${JSON.stringify(base)};
    var key=${JSON.stringify(keyParam)};
    var mediaPromises={};
    var configPromise=fetch(base+'/site_config/published'+key,{cache:'no-store'})
      .then(function(r){return r.ok?r.text():null;})
      .then(function(txt){
        if(!txt)return null;
        var parsed=JSON.parse(txt);
        try{
          var tVals=parsed&&parsed.fields&&parsed.fields.therapists&&parsed.fields.therapists.arrayValue&&parsed.fields.therapists.arrayValue.values;
          if(Array.isArray(tVals)){
            var seen={};
            var topCount=Math.min(tVals.length,4);
            for(var i=0;i<topCount;i++){
              var tf=tVals[i]&&tVals[i].mapValue&&tVals[i].mapValue.fields;
              var hasThumb=tf&&tf.photoThumb&&tf.photoThumb.stringValue;
              var photo=tf&&tf.photo&&tf.photo.stringValue;
              if(!hasThumb&&typeof photo==='string'&&photo.indexOf('fsmedia:')===0){
                var id=photo.slice(8).trim();
                if(id&&!seen[id]){
                  seen[id]=1;
                  mediaPromises[id]=fetch(base+'/site_media/'+encodeURIComponent(id)+key,{cache:'no-store'})
                    .then(function(mr){return mr.ok?mr.json():null;})
                    .catch(function(){return null;});
                }
              }
            }
          }
        }catch(_e){}
        return parsed;
      })
      .catch(function(){return null;});
    window.__ROYAL_BOOT__={configPromise:configPromise,mediaPromises:mediaPromises};
  } catch(e){}
})();
</script>`;
        return html.replace('</head>', `${inlineScript}\n  </head>`);
      } catch {
        return html;
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), firestoreBootPrefetchPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 600,
      cssCodeSplit: true,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/motion/') || id.includes('node_modules/framer-motion/')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) {
              return 'vendor-firebase';
            }
          },
        },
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
