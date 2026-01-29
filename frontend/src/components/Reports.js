// src/components/Reports.js - VERSION CORRIGÉE SANS DOUBLON DE TITRE
import React, { useState } from 'react';
import api, { reportsAPI, downloadBlob, getFilenameFromHeaders } from '../api';
import ReportsParameters from './ReportsParameters';
import './Reports.css';

const Reports = ({ hideHeader = false }) => { // AJOUT: prop hideHeader
  const [generating, setGenerating] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [reportParameters, setReportParameters] = useState({});

  const handleParametersChange = (parameters) => {
    setReportParameters(parameters);
  };

  const generateFullReport = async () => {
    try {
      setGenerating('full');
      
      const payload = {
        parameters: reportParameters,
        options: {
          include_charts: reportParameters.includeCharts || true,
          include_summary: reportParameters.includeSummary || true,
          include_recommendations: reportParameters.includeRecommendations || true
        }
      };

      const response = await reportsAPI.generateFullReport(payload);
      
      if (response.data.report_id) {
        alert(`Rapport généré avec succès! ID: ${response.data.report_id}`);
        
        // Téléchargement automatique si URL disponible
        if (response.data.download_url) {
          window.open(response.data.download_url, '_blank');
        }
      } else {
        alert('Rapport généré avec succès!');
      }
    } catch (error) {
      console.error('Error generating report:', error);
      alert(`Erreur lors de la génération du rapport: ${error.message}`);
    } finally {
      setGenerating(null);
    }
  };

  const generatePDFReport = async () => {
    try {
      setGenerating('pdf');
      
      const payload = {
        date_debut: reportParameters.dateDebut,
        date_fin: reportParameters.dateFin,
        type_rapport: reportParameters.typeRapport,
        format_sortie: reportParameters.formatSortie,
        include_users: reportParameters.includeUsers,
        include_documents: reportParameters.includeDocuments,
        include_notifications: reportParameters.includeNotifications,
        include_stats: reportParameters.includeStats,
        niveau_detail: reportParameters.detailLevel,
        tri_par: reportParameters.triPar,
        ordre_tri: reportParameters.ordreTri,
        include_charts: reportParameters.includeCharts || true,
        include_summary: reportParameters.includeSummary || true
      };

      const response = await reportsAPI.generatePDFReport(payload);
      
      console.log('📊 Réponse PDF:', {
        size: response.data.size,
        type: response.data.type
      });

      if (response.data.size === 0) {
        throw new Error('Le serveur a retourné un fichier vide');
      }

      // Utiliser getFilenameFromHeaders pour extraire le nom de fichier
      const filename = getFilenameFromHeaders(response.headers) 
        || `rapport_${reportParameters.typeRapport}_${new Date().getTime()}.pdf`;

      // Utiliser downloadBlob pour télécharger
      downloadBlob(response.data, filename);
      alert('PDF généré et téléchargé avec succès!');

    } catch (error) {
      console.error('❌ Erreur PDF:', error);
      
      // Gestion d'erreur détaillée
      if (error.response) {
        const status = error.response.status;
        switch (status) {
          case 404:
            alert('Endpoint PDF non trouvé. Vérifiez la configuration du serveur.');
            break;
          case 500:
            alert('Erreur interne du serveur lors de la génération PDF.');
            break;
          case 403:
            alert('Permission refusée pour générer le PDF.');
            break;
          default:
            alert(`Erreur serveur ${status} lors de la génération PDF.`);
        }
      } else if (error.request) {
        alert('Pas de réponse du serveur. Vérifiez votre connexion.');
      } else {
        alert(`Erreur: ${error.message}`);
      }
    } finally {
      setGenerating(null);
    }
  };

  const exportData = async (type) => {
    try {
      setExporting(type);
      
      const params = {
        date_debut: reportParameters.dateDebut,
        date_fin: reportParameters.dateFin,
        tri_par: reportParameters.triPar,
        ordre_tri: reportParameters.ordreTri
      };

      const response = await reportsAPI.exportData(type, params);
      
      if (response.data.size === 0) {
        throw new Error('Fichier exporté vide');
      }
      
      // Utiliser getFilenameFromHeaders pour extraire le nom de fichier
      const filename = getFilenameFromHeaders(response.headers) 
        || `export_${type}_${new Date().toISOString().split('T')[0]}.csv`;
      
      // Utiliser downloadBlob pour télécharger
      downloadBlob(response.data, filename);
      alert(`Export ${type} réussi!`);
      
    } catch (error) {
      console.error(`Error exporting ${type}:`, error);
      alert(`Erreur lors de l'export ${type}: ${error.message}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="reports-page">
      {/* SUPPRIMER LE HEADER INTERNE SI hideHeader EST TRUE */}
      {!hideHeader && (
        <div className="page-header">
          <h1>Rapports et Exportations</h1>
          <p>Générez des rapports personnalisés et exportez les données du système</p>
        </div>
      )}

      {/* Paramètres des rapports */}
      <ReportsParameters 
        onParametersChange={handleParametersChange}
        initialParams={reportParameters}
      />

      <div className="reports-grid">
        {/* Génération de rapports */}
        <div className="report-section">
          <h2>📄 Génération de Rapports</h2>
          <div className="report-cards">
            <div className="report-card">
              <h3>Rapport Complet</h3>
              <p>Rapport détaillé avec toutes les statistiques et analyses selon vos paramètres</p>
              <div className="report-params-preview">
                <small>Format: {reportParameters.formatSortie?.toUpperCase() || 'PDF'} | 
                Période: {reportParameters.dateDebut ? `${reportParameters.dateDebut} à ${reportParameters.dateFin}` : 'Toutes dates'}</small>
              </div>
              <button 
                onClick={generateFullReport}
                disabled={generating === 'full'}
                className="btn-primary"
              >
                {generating === 'full' ? '⏳ Génération...' : '📊 Générer Rapport'}
              </button>
            </div>

            <div className="report-card">
              <h3>Rapport PDF</h3>
              <p>Rapport formaté en PDF pour impression et archivage</p>
              <div className="report-params-preview">
                <small>Type: {reportParameters.typeRapport || 'Complet'} | 
                Détail: {reportParameters.detailLevel || 'Normal'}</small>
              </div>
              <button 
                onClick={generatePDFReport}
                disabled={generating === 'pdf'}
                className="btn-secondary"
              >
                {generating === 'pdf' ? '⏳ Génération...' : '📄 Générer PDF'}
              </button>
            </div>
          </div>
        </div>

        {/* Export de données */}
        <div className="report-section">
          <h2>📤 Export de Données</h2>
          <div className="export-cards">
            <div className="export-card">
              <h3>👥 Utilisateurs</h3>
              <p>Export de tous les utilisateurs avec leurs informations</p>
              <button 
                onClick={() => exportData('users')}
                disabled={exporting === 'users'}
                className="btn-outline"
              >
                {exporting === 'users' ? '⏳ Export...' : '📥 Exporter CSV'}
              </button>
            </div>

            <div className="export-card">
              <h3>📁 Documents</h3>
              <p>Export de tous les documents avec leurs statuts</p>
              <button 
                onClick={() => exportData('documents')}
                disabled={exporting === 'documents'}
                className="btn-outline"
              >
                {exporting === 'documents' ? '⏳ Export...' : '📥 Exporter CSV'}
              </button>
            </div>

            <div className="export-card">
              <h3>🔔 Notifications</h3>
              <p>Export de l'historique des notifications</p>
              <button 
                onClick={() => exportData('notifications')}
                disabled={exporting === 'notifications'}
                className="btn-outline"
              >
                {exporting === 'notifications' ? '⏳ Export...' : '📥 Exporter CSV'}
              </button>
            </div>
          </div>
        </div>

        {/* Statistiques rapides */}
        <div className="report-section">
          <h2>📈 Aperçu des Données</h2>
          <div className="quick-stats">
            <div className="stat-card">
              <span className="stat-number">
                {reportParameters.dateDebut ? 'Filtré' : 'Toutes'}
              </span>
              <span className="stat-label">Données incluses</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">
                {reportParameters.typeRapport === 'synthese' ? 'Résumé' : 
                 reportParameters.typeRapport === 'audit' ? 'Audit' : 'Complet'}
              </span>
              <span className="stat-label">Type de rapport</span>
            </div>
            <div className="stat-card">
              <span className="stat-number">
                {reportParameters.formatSortie?.toUpperCase() || 'PDF'}
              </span>
              <span className="stat-label">Format de sortie</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Reports;