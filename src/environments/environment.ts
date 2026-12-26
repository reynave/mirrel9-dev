export const environment = {
  production: true,
  // The production build is usually served behind the same reverse proxy as the REST API.
  apiUrl: '/api/v1',
  // Website yang di-preview di <iframe> layar Home: origin yang sama dengan website
  // (reverse proxy). Ganti ke URL absolut bila website produksi ada di origin lain.
  siteUrl: '/',
};
