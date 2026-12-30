// Static assets are served first (assets-first routing is the default);
// this script only handles requests that match no asset, plus the cron
// trigger that keeps the free-tier Render backend from spinning down.
const BACKEND_HEALTH_URL =
  "https://building-collective-backend.onrender.com/actuator/health";

export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      fetch(BACKEND_HEALTH_URL).catch(() => {
        // A failed ping still counts as inbound traffic for Render;
        // the next trigger in 10 minutes retries.
      }),
    );
  },
};
