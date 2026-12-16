import axios from 'axios';

// API Base URL loaded from environment variables (Vite requires VITE_ prefix)
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const getAuthToken = () => {
  return (
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    sessionStorage.getItem('token') ||
    null
  );
};

// Configured Axios instance with base URL
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const attachTokenInterceptor = (config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
};

// Automatically attach Bearer token to all api requests
api.interceptors.request.use(attachTokenInterceptor);

// Also attach token globally to axios requests for consistency
axios.interceptors.request.use(attachTokenInterceptor);

export default api;