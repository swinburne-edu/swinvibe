// PM2 process file for SWIN VIBES (no Docker). Run from the repository root:
//   pm2 start deploy/ecosystem.config.cjs && pm2 save && pm2 startup
// Both apps listen on 127.0.0.1 only; Nginx is the only public entry point (deploy/nginx/swinvibes.conf).
const path = require('node:path');
const root = path.resolve(__dirname, '..');

module.exports = {
  apps: [
    {
      name: 'swinvibes-cms',
      cwd: path.join(root, 'cms'),
      script: 'node_modules/directus/cli.js',
      args: 'start',
      // Directus reads cms/.env by itself (HOST=127.0.0.1, PORT=8055)
      env: { NODE_ENV: 'production' },
      instances: 1, // keep 1: the scheduler (cron publish) and in-memory flipbook queue assume a single process
      exec_mode: 'fork',
      max_memory_restart: '1G',
      kill_timeout: 15000,
      out_file: path.join(root, 'logs', 'cms.out.log'),
      error_file: path.join(root, 'logs', 'cms.err.log'),
      time: true,
    },
    {
      name: 'swinvibes-site',
      cwd: path.join(root, 'site'),
      script: '.output/server/index.mjs',
      node_args: '--env-file=.env', // Nuxt's built server does not load .env on its own
      env: { NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '3000' },
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      out_file: path.join(root, 'logs', 'site.out.log'),
      error_file: path.join(root, 'logs', 'site.err.log'),
      time: true,
    },
  ],
};
