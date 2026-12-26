export const environment = {
  production: false,
  // Base URL of the Express REST API server (the `server` folder); see server/.env PORT=3000.
  apiUrl: 'http://localhost:3000/api/v1',
  // Website yang di-preview di <iframe> layar Home (`home.html`); origin-nya beda dengan
  // CMS (http://localhost:4200) sehingga server wajib mengizinkan pembingkaian (FRAME_ANCESTORS).
  siteUrl: 'http://localhost:3000/',
};
