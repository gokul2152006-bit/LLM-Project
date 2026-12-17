const configuredOrigin = process.env.TOKENWISE_API_ORIGIN;
if (!configuredOrigin) throw new Error('Set TOKENWISE_API_ORIGIN to the deployed backend HTTPS origin.');

const backend = new URL(configuredOrigin);
if (backend.protocol !== 'https:' || backend.origin !== configuredOrigin.replace(/\/$/, '')) {
  throw new Error('TOKENWISE_API_ORIGIN must be an HTTPS origin without a path.');
}

export const config = {
  framework: 'vite',
  rewrites: [
    ...['api', 'reports', 'price-alerts'].map(path => ({
      source: `/${path}/:suffix*`,
      destination: `${backend.origin}/${path}/:suffix*`,
    })),
    {source: '/embed', destination: '/index.html'},
  ],
};
