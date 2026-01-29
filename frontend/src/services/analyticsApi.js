// src/services/analyticsApi.js
import api from '../api';

export const analyticsApi = {
  // Récupérer les données analytiques pour l'étudiant
  getStudentAnalytics: async (timeRange = 'month') => {
    try {
      const response = await api.get('/users/student/stats/');
      return response.data;
    } catch (error) {
      console.error('Error fetching student analytics:', error);
      throw error;
    }
  },

  // Récupérer les données détaillées pour le dashboard étudiant
  getStudentDashboard: async () => {
    try {
      const response = await api.get('/users/student/dashboard/');
      return response.data;
    } catch (error) {
      console.error('Error fetching student dashboard:', error);
      throw error;
    }
  },

  // Récupérer les données admin (si l'utilisateur est admin)
  getAdminAnalytics: async () => {
    try {
      const response = await api.get('/users/admin/analytics/');
      return response.data;
    } catch (error) {
      console.error('Error fetching admin analytics:', error);
      throw error;
    }
  },

  // Générer un rapport PDF
  generatePdfReport: async () => {
    try {
      const response = await api.post('/users/admin/generate-pdf-report/', {}, {
        responseType: 'blob'
      });
      
      // Télécharger le blob
      const url = window.URL.createObjectURL(response.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rapport_admin_${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      return { success: true };
    } catch (error) {
      console.error('Error generating PDF report:', error);
      throw error;
    }
  },

  // Exporter les données
  exportData: async (exportType = 'users') => {
    try {
      const response = await api.get(`/users/admin/export-data/?type=${exportType}`, {
        responseType: 'blob'
      });
      
      // Télécharger le blob
      const url = window.URL.createObjectURL(response.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `export_${exportType}_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      return { success: true };
    } catch (error) {
      console.error('Error exporting data:', error);
      throw error;
    }
  }
};

export default analyticsApi;