// app.json holds the config; this only lets a host pick where the site lives.
// GitHub Pages serves it under /trip-story-app/waystory (the default in app.json);
// Cloudflare Pages serves it at the root, so its build sets EXPO_BASE_URL=/.
module.exports = ({ config }) => {
  const base = process.env.EXPO_BASE_URL;
  if (base === undefined) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl: base === '/' ? '' : base.replace(/\/$/, '') } };
};
