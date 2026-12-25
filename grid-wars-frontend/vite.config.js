import {defineConfig} from 'vite'

const proxy={'/api':{target:process.env.GRID_WARS_API || 'http://127.0.0.1:5094',ws:true}}
export default defineConfig({
  esbuild:{jsx:'automatic'},
  preview:{proxy},
  server:{port:5173,proxy},
})
