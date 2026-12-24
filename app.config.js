// app.json is the configuration. This only adds the sub-path the website is
// served from, when it isn't at the root of a domain (see scripts/build_web.js).
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_PATH || '' },
});
