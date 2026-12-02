function frontendOrigins(env) {
  const configured = env.ALLOWED_ORIGIN || env.FRONTEND_URL;
  if (!configured) {
    return env.NODE_ENV === 'production' ? [] : ['http://127.0.0.1:5173', 'http://localhost:5173'];
  }

  const url = URL.canParse(configured) && new URL(configured);
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Set ALLOWED_ORIGIN or FRONTEND_URL to an HTTP or HTTPS frontend URL.');
  }
  return [url.origin];
}

module.exports = frontendOrigins;
