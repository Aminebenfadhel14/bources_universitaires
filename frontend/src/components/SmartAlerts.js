// src/components/SmartAlerts.js
import React, { useState, useEffect } from 'react';
import api from '../api';
import './SmartAlerts.css';

const SmartAlerts = ({ user, onAction }) => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAlerts();
  }, [user]);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      
      // Chargement des données nécessaires pour les alertes
      const [documents, applications, deadlines] = await Promise.all([
        api.get('/api/student/documents/'),
        api.get('/api/student/applications/'),
        api.get('/api/student/deadlines/')
      ]);

      const generatedAlerts = generateAlerts(
        documents.data,
        applications.data,
        deadlines.data
      );

      setAlerts(generatedAlerts);
    } catch (error) {
      console.error('Erreur chargement alertes:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateAlerts = (documents, applications, deadlines) => {
    const alerts = [];

    // Alertes documents manquants ou expirés
    const pendingDocs = documents.filter(doc => 
      !doc.is_verified && !doc.is_rejected
    );
    if (pendingDocs.length > 0) {
      alerts.push({
        id: 'pending-documents',
        type: 'warning',
        title: 'Documents en attente',
        message: `${pendingDocs.length} document(s) en attente de validation`,
        action: '/documents',
        priority: 'high',
        icon: '📁'
      });
    }

    // Alertes délais imminents (moins de 3 jours)
    const urgentDeadlines = deadlines.filter(deadline => {
      const timeDiff = new Date(deadline.deadline_date) - new Date();
      return timeDiff > 0 && timeDiff < 3 * 24 * 60 * 60 * 1000;
    });

    if (urgentDeadlines.length > 0) {
      alerts.push({
        id: 'urgent-deadlines',
        type: 'danger',
        title: 'Délais urgents',
        message: `${urgentDeadlines.length} délai(s) dans moins de 3 jours`,
        action: '/applications',
        priority: 'critical',
        icon: '⏰'
      });
    }

    // Alertes demandes incomplètes
    const incompleteApps = applications.filter(app => 
      app.status === 'draft' || app.status === 'needs_info'
    );
    if (incompleteApps.length > 0) {
      alerts.push({
        id: 'incomplete-applications',
        type: 'info',
        title: 'Demandes à compléter',
        message: `${incompleteApps.length} demande(s) nécessitent votre attention`,
        action: '/applications',
        priority: 'medium',
        icon: '📝'
      });
    }

    return alerts;
  };

  const handleDismiss = (alertId) => {
    setAlerts(prev => prev.filter(alert => alert.id !== alertId));
    // Optionnel: Marquer comme lu en base de données
  };

  if (loading) {
    return <div className="alerts-loading">Chargement des alertes...</div>;
  }

  if (alerts.length === 0) {
    return (
      <div className="no-alerts">
        <div className="no-alerts-icon">🎉</div>
        <p>Aucune alerte pour le moment</p>
        <span>Tout est à jour !</span>
      </div>
    );
  }

  return (
    <div className="smart-alerts-container">
      <div className="alerts-header">
        <h3>🚨 Alertes Importantes</h3>
        <button onClick={loadAlerts} className="btn-refresh-alerts">
          🔄
        </button>
      </div>
      
      <div className="alerts-list">
        {alerts.map(alert => (
          <div key={alert.id} className={`alert-item ${alert.type} priority-${alert.priority}`}>
            <div className="alert-icon">{alert.icon}</div>
            
            <div className="alert-content">
              <div className="alert-header">
                <h4>{alert.title}</h4>
                <button 
                  onClick={() => handleDismiss(alert.id)}
                  className="btn-dismiss-alert"
                >
                  ×
                </button>
              </div>
              <p>{alert.message}</p>
              
              <div className="alert-actions">
                <button 
                  onClick={() => onAction(alert.action)}
                  className="btn-alert-action"
                >
                  Voir les détails →
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SmartAlerts;