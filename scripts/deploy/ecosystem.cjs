// eslint-disable-next-line @typescript-eslint/no-require-imports
const { join } = require("node:path");

module.exports = function ecosystem(name, port) {
  const root = process.env.ORGGRID_RELEASE_ROOT;
  const release = process.env.ORGGRID_RELEASE_DIR;
  const instances = Number(process.env.ORGGRID_WORKERS || 2);
  if (!root || !release || !Number.isInteger(instances) || instances < 1 || instances > 4) {
    throw new Error("Run ./deploy.sh: it sets the release folder and a worker count from 1 to 4.");
  }
  return {
    apps: [{
      name,
      cwd: root,
      script: join(root, "launcher.cjs"),
      exec_mode: "cluster",
      instances,
      watch: false,
      autorestart: true,
      min_uptime: "20s",
      max_restarts: 20,
      restart_delay: 4000,
      max_memory_restart: "600M",
      listen_timeout: 15000,
      kill_timeout: 15000,
      merge_logs: true,
      out_file: join(root, "shared/logs/out.log"),
      error_file: join(root, "shared/logs/error.log"),
      env: {
        NODE_ENV: "production",
        PORT: String(port),
        ORGGRID_RELEASE_DIR: release,
        ORGGRID_RELEASE_ID: process.env.ORGGRID_RELEASE_ID,
        ORGGRID_HEALTH_DIR: process.env.ORGGRID_HEALTH_DIR,
        ORGGRID_STATIC_DIR: join(root, "shared/_next/static"),
      },
    }],
  };
};
