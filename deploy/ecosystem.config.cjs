// PM2: sudo -u smetaai -H pm2 start /var/www/smeta-ai/deploy/ecosystem.config.cjs && sudo -u smetaai -H pm2 save
module.exports = {
  apps: [
    {
      name: "smeta-ai",
      cwd: "/var/www/smeta-ai",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3003",
      env: { NODE_ENV: "production" },
      max_memory_restart: "800M",
      time: true,
    },
  ],
};
