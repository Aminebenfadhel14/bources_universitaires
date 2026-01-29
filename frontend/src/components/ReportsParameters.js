// src/components/ReportsParameters.js
import React, { useState } from 'react';
import './ReportsParameters.css';

const ReportsParameters = ({ onParametersChange, initialParams = {} }) => {
  const [parameters, setParameters] = useState({
    dateDebut: initialParams.dateDebut || '',
    dateFin: initialParams.dateFin || '',
    typeRapport: initialParams.typeRapport || 'complet',
    formatSortie: initialParams.formatSortie || 'pdf',
    includeUsers: initialParams.includeUsers ?? true,
    includeDocuments: initialParams.includeDocuments ?? true,
    includeNotifications: initialParams.includeNotifications ?? true,
    includeStats: initialParams.includeStats ?? true,
    detailLevel: initialParams.detailLevel || 'normal',
    triPar: initialParams.triPar || 'date',
    ordreTri: initialParams.ordreTri || 'descendant'
  });

  const handleChange = (field, value) => {
    const newParams = {
      ...parameters,
      [field]: value
    };
    setParameters(newParams);
    onParametersChange(newParams);
  };

  const handleDateRangeChange = (start, end) => {
    const newParams = {
      ...parameters,
      dateDebut: start,
      dateFin: end
    };
    setParameters(newParams);
    onParametersChange(newParams);
  };

  const setPresetDateRange = (preset) => {
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();

    switch (preset) {
      case 'today':
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);
        break;
      case 'yesterday':
        startDate.setDate(now.getDate() - 1);
        startDate.setHours(0, 0, 0, 0);
        endDate.setDate(now.getDate() - 1);
        endDate.setHours(23, 59, 59, 999);
        break;
      case 'this_week':
        startDate.setDate(now.getDate() - now.getDay());
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(23, 59, 59, 999);
        break;
      case 'last_week':
        startDate.setDate(now.getDate() - now.getDay() - 7);
        startDate.setHours(0, 0, 0, 0);
        endDate.setDate(now.getDate() - now.getDay() - 1);
        endDate.setHours(23, 59, 59, 999);
        break;
      case 'this_month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        break;
      case 'last_month':
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        break;
      case 'this_year':
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
        break;
      default:
        return;
    }

    handleDateRangeChange(
      startDate.toISOString().split('T')[0],
      endDate.toISOString().split('T')[0]
    );
  };

  const resetParameters = () => {
    const defaultParams = {
      dateDebut: '',
      dateFin: '',
      typeRapport: 'complet',
      formatSortie: 'pdf',
      includeUsers: true,
      includeDocuments: true,
      includeNotifications: true,
      includeStats: true,
      detailLevel: 'normal',
      triPar: 'date',
      ordreTri: 'descendant'
    };
    setParameters(defaultParams);
    onParametersChange(defaultParams);
  };

  return (
    <div className="reports-parameters">
      <div className="parameters-header">
        <h3>⚙️ Paramètres du Rapport</h3>
        <button 
          onClick={resetParameters}
          className="btn-reset"
        >
          🔄 Réinitialiser
        </button>
      </div>

      <div className="parameters-grid">
        {/* Période */}
        <div className="parameter-group">
          <label className="parameter-label">📅 Période</label>
          <div className="date-presets">
            <button onClick={() => setPresetDateRange('today')}>Aujourd'hui</button>
            <button onClick={() => setPresetDateRange('yesterday')}>Hier</button>
            <button onClick={() => setPresetDateRange('this_week')}>Cette semaine</button>
            <button onClick={() => setPresetDateRange('last_week')}>Semaine dernière</button>
            <button onClick={() => setPresetDateRange('this_month')}>Ce mois</button>
            <button onClick={() => setPresetDateRange('last_month')}>Mois dernier</button>
          </div>
          <div className="date-inputs">
            <div className="input-group">
              <label>Du</label>
              <input
                type="date"
                value={parameters.dateDebut}
                onChange={(e) => handleChange('dateDebut', e.target.value)}
              />
            </div>
            <div className="input-group">
              <label>Au</label>
              <input
                type="date"
                value={parameters.dateFin}
                onChange={(e) => handleChange('dateFin', e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Type de rapport */}
        <div className="parameter-group">
          <label className="parameter-label">📊 Type de Rapport</label>
          <select
            value={parameters.typeRapport}
            onChange={(e) => handleChange('typeRapport', e.target.value)}
            className="parameter-select"
          >
            <option value="complet">Rapport Complet</option>
            <option value="synthese">Synthèse</option>
            <option value="utilisateurs">Rapport Utilisateurs</option>
            <option value="documents">Rapport Documents</option>
            <option value="notifications">Rapport Notifications</option>
            <option value="audit">Rapport d'Audit</option>
          </select>
        </div>

        {/* Format de sortie */}
        <div className="parameter-group">
          <label className="parameter-label">📤 Format de Sortie</label>
          <div className="radio-group">
            <label className="radio-label">
              <input
                type="radio"
                value="pdf"
                checked={parameters.formatSortie === 'pdf'}
                onChange={(e) => handleChange('formatSortie', e.target.value)}
              />
              <span>PDF</span>
            </label>
            <label className="radio-label">
              <input
                type="radio"
                value="excel"
                checked={parameters.formatSortie === 'excel'}
                onChange={(e) => handleChange('formatSortie', e.target.value)}
              />
              <span>Excel</span>
            </label>
            <label className="radio-label">
              <input
                type="radio"
                value="csv"
                checked={parameters.formatSortie === 'csv'}
                onChange={(e) => handleChange('formatSortie', e.target.value)}
              />
              <span>CSV</span>
            </label>
            <label className="radio-label">
              <input
                type="radio"
                value="html"
                checked={parameters.formatSortie === 'html'}
                onChange={(e) => handleChange('formatSortie', e.target.value)}
              />
              <span>HTML</span>
            </label>
          </div>
        </div>

        {/* Sections à inclure */}
        <div className="parameter-group">
          <label className="parameter-label">📋 Sections à Inclure</label>
          <div className="checkbox-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeUsers}
                onChange={(e) => handleChange('includeUsers', e.target.checked)}
              />
              <span>👥 Utilisateurs</span>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeDocuments}
                onChange={(e) => handleChange('includeDocuments', e.target.checked)}
              />
              <span>📁 Documents</span>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeNotifications}
                onChange={(e) => handleChange('includeNotifications', e.target.checked)}
              />
              <span>🔔 Notifications</span>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeStats}
                onChange={(e) => handleChange('includeStats', e.target.checked)}
              />
              <span>📈 Statistiques</span>
            </label>
          </div>
        </div>

        {/* Niveau de détail */}
        <div className="parameter-group">
          <label className="parameter-label">🔍 Niveau de Détail</label>
          <select
            value={parameters.detailLevel}
            onChange={(e) => handleChange('detailLevel', e.target.value)}
            className="parameter-select"
          >
            <option value="minimal">Minimal</option>
            <option value="normal">Normal</option>
            <option value="detaillé">Détaillé</option>
            <option value="complet">Complet (Debug)</option>
          </select>
        </div>

        {/* Tri et ordre */}
        <div className="parameter-group">
          <label className="parameter-label">🔢 Tri des Données</label>
          <div className="sort-group">
            <select
              value={parameters.triPar}
              onChange={(e) => handleChange('triPar', e.target.value)}
              className="parameter-select"
            >
              <option value="date">Date</option>
              <option value="nom">Nom</option>
              <option value="type">Type</option>
              <option value="statut">Statut</option>
              <option value="quantite">Quantité</option>
            </select>
            <select
              value={parameters.ordreTri}
              onChange={(e) => handleChange('ordreTri', e.target.value)}
              className="parameter-select"
            >
              <option value="ascendant">Croissant (A-Z)</option>
              <option value="descendant">Décroissant (Z-A)</option>
            </select>
          </div>
        </div>

        {/* Options avancées */}
        <div className="parameter-group">
          <label className="parameter-label">⚡ Options Avancées</label>
          <div className="advanced-options">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeCharts}
                onChange={(e) => handleChange('includeCharts', e.target.checked)}
              />
              <span>📊 Inclure les graphiques</span>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeSummary}
                onChange={(e) => handleChange('includeSummary', e.target.checked)}
              />
              <span>📋 Inclure le résumé exécutif</span>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={parameters.includeRecommendations}
                onChange={(e) => handleChange('includeRecommendations', e.target.checked)}
              />
              <span>💡 Inclure les recommandations</span>
            </label>
          </div>
        </div>
      </div>

      {/* Résumé des paramètres */}
      <div className="parameters-summary">
        <h4>📋 Résumé des Paramètres</h4>
        <div className="summary-content">
          <p><strong>Période:</strong> {parameters.dateDebut || 'Début'} - {parameters.dateFin || 'Fin'}</p>
          <p><strong>Type:</strong> {parameters.typeRapport}</p>
          <p><strong>Format:</strong> {parameters.formatSortie.toUpperCase()}</p>
          <p><strong>Détail:</strong> {parameters.detailLevel}</p>
        </div>
      </div>
    </div>
  );
};

export default ReportsParameters;