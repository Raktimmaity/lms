// VITE_API_URL holds the backend base URL (e.g. https://api.example.com).
// The "/api" prefix is added here, so it must not be included in the env value.
// Leave it empty to use the same origin (e.g. through the Vite dev proxy).
const base = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/i, '')

export const API_URL = `${base}/api`
