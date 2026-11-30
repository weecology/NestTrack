const configured = import.meta.env.VITE_API_URL as string | undefined;

// In dev the page runs on Vite and talks to the Flask server on another port. A
// production build is served by Flask itself, so the API is same-origin and the
// prefix is empty, which makes every request a relative URL. Override with
// VITE_API_URL if you ever need to point the dev page somewhere else.
export const API_URL = configured ?? (import.meta.env.PROD ? "" : "http://localhost:5000");