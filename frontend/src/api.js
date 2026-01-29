// src/api.js - VERSION CORRIGÉE
import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

const getCSRFToken = () => {
  const name = 'csrftoken';
  let cookieValue = null;
  if (document.cookie && document.cookie !== '') {
    const cookies = document.cookie.split(';');
    for (let i = 0; i < cookies.length; i++) {
      const cookie = cookies[i].trim();
      if (cookie.substring(0, name.length + 1) === (name + '=')) {
        cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
        break;
      }
    }
  }
  return cookieValue;
};

const getAuthToken = () => {
  return localStorage.getItem('token') || sessionStorage.getItem('token');
};

const getAuthHeader = () => {
  const token = getAuthToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
};

api.interceptors.request.use(
  (config) => {
    const csrfToken = getCSRFToken();
    
    if (['post', 'put', 'delete', 'patch'].includes(config.method?.toLowerCase())) {
      if (csrfToken) {
        config.headers['X-CSRFToken'] = csrfToken;
      }
    }

    const authHeader = getAuthHeader();
    if (authHeader.Authorization) {
      config.headers['Authorization'] = authHeader.Authorization;
    }

    if (config.responseType === 'blob') {
      config.timeout = 60000;
    }

    return config;
  },
  (error) => {
    console.error('Erreur intercepteur requête:', error);
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      console.log('Non authentifié - redirection nécessaire');
    } else if (error.response?.status === 403) {
      console.error('Accès refusé');
    } else if (error.response?.status === 500) {
      console.error('Erreur serveur 500');
    }
    
    return Promise.reject(error);
  }
);

// Fonctions utilitaires pour les téléchargements
export const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

export const getFilenameFromHeaders = (headers) => {
  const contentDisposition = headers['content-disposition'];
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    if (filenameMatch && filenameMatch[1]) {
      return filenameMatch[1].replace(/['"]/g, '');
    }
  }
  return null;
};

// Configuration spéciale pour les rapports
export const reportsAPI = {
  generateFullReport: (data) => api.post('/users/admin/generate-report/', data),
  
  generatePDFReport: async (payload) => {
    try {
      console.log('📤 Envoi demande PDF:', payload);
      
      const response = await api.post('/users/admin/generate-pdf-report/', payload, {
        responseType: 'blob',
        timeout: 60000,
        headers: {
          'Content-Type': 'application/json',
        }
      });

      console.log('✅ Réponse PDF reçue:', {
        status: response.status,
        size: response.data.size,
        type: response.data.type
      });

      return response;
    } catch (error) {
      console.error('❌ Erreur API PDF:', error);
      throw error;
    }
  },
  
  exportData: (type, params) => api.get(`/users/admin/export-data/?type=${type}`, {
    params: params,
    responseType: 'blob',
    timeout: 60000
  })
};

export default api;