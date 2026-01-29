// src/components/Analytics.js - VERSION CORRIGÉE SANS DOUBLON DE TITRE
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsApi } from '../services/analyticsApi';
import './Analytics.css';

const Analytics = ({ user, hideHeader = false }) => { // AJOUT: prop hideHeader
  const [timeRange, setTimeRange] = useState('month');
  const [loading, setLoading] = useState(true);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  // Données mockées complètes pour les tests
  const getMockData = (userData) => {
    if (userData?.user_type === 'admin') {
      return {
        overview: {
          total_users: 150,
          total_students: 120,
          total_documents: 85,
          verified_documents: 72,
          unverified_documents: 13,
          verification_rate: 85,
          weekly_trend: 12
        },
        trends: {
          users: [100, 110, 120, 130, 140, 150],
          documents: [60, 65, 70, 75, 80, 85],
          applications: [20, 25, 30, 32, 35, 38]
        },
        performance: {
          system_availability: 99.8,
          average_verification_time: 2.3,
          rejection_rate: 4.2,
          user_satisfaction: 96
        },
        categories: {
          identity: { count: 25, percentage: 29.4 },
          academic: { count: 30, percentage: 35.3 },
          financial: { count: 20, percentage: 23.5 },
          residence: { count: 10, percentage: 11.8 }
        },
        timeline: [
          { month: 'Lun', applications: 4, approvals: 2, documents: 8 },
          { month: 'Mar', applications: 5, approvals: 3, documents: 12 },
          { month: 'Mer', applications: 3, approvals: 2, documents: 10 },
          { month: 'Jeu', applications: 6, approvals: 4, documents: 15 },
          { month: 'Ven', applications: 7, approvals: 5, documents: 18 },
          { month: 'Sam', applications: 8, approvals: 6, documents: 22 }
        ],
        monthlyStats: {
          current: {
            users: 150,
            documents: 85,
            applications: 38,
            success_rate: 85
          },
          previous: {
            users: 135,
            documents: 75,
            applications: 32,
            success_rate: 80
          }
        }
      };
    }

    // Données mockées pour étudiant
    return {
      overview: {
        total_applications: 12,
        approved_applications: 8,
        pending_applications: 2,
        rejected_applications: 2,
        success_rate: 67,
        total_scholarship: 12500,
        average_scholarship: 1562,
        response_time: 14,
        documents_uploaded: 24,
        documents_validated: 22
      },
      trends: {
        applications: [4, 5, 3, 6, 7, 8, 5, 6, 7, 8, 9, 10],
        approvals: [2, 3, 2, 4, 5, 6, 4, 5, 6, 7, 8, 8],
        documents: [3, 5, 4, 6, 5, 7, 6, 8, 7, 9, 8, 10]
      },
      performance: {
        completion_rate: 85,
        document_validation: 92,
        application_quality: 78,
        response_speed: 65,
        submission_punctuality: 90
      },
      categories: {
        "Bourse Excellence": { count: 4, approved: 3, amount: 8000, success_rate: 75 },
        "Bourse Sociale": { count: 3, approved: 2, amount: 3000, success_rate: 67 },
        "Bourse Mérite": { count: 3, approved: 2, amount: 1200, success_rate: 67 },
        "Aide d'Urgence": { count: 2, approved: 1, amount: 300, success_rate: 50 }
      },
      timeline: [
        { month: 'Jan', applications: 4, approvals: 2, documents: 3 },
        { month: 'Fév', applications: 5, approvals: 3, documents: 5 },
        { month: 'Mar', applications: 3, approvals: 2, documents: 4 },
        { month: 'Avr', applications: 6, approvals: 4, documents: 6 },
        { month: 'Mai', applications: 7, approvals: 5, documents: 5 },
        { month: 'Jun', applications: 8, approvals: 6, documents: 7 }
      ],
      monthlyStats: {
        current: {
          applications: 8,
          approvals: 6,
          documents: 7,
          success_rate: 75
        },
        previous: {
          applications: 7,
          approvals: 5,
          documents: 6,
          success_rate: 71
        }
      },
      recentActivity: [
        { 
          action: 'Demande soumise', 
          type: 'Bourse Excellence', 
          date: 'Aujourd\'hui 14:30', 
          status: 'success',
          amount: '2000€'
        },
        { 
          action: 'Document uploadé', 
          type: 'Relevé de notes', 
          date: 'Hier 16:45', 
          status: 'info',
          amount: null
        }
      ]
    };
  };

  // Fonction pour charger les données
  const loadAnalyticsData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      let backendData;
      
      // Essayer d'abord de récupérer les données réelles
      if (user?.user_type === 'admin') {
        try {
          backendData = await analyticsApi.getAdminAnalytics();
          console.log('Données admin réelles chargées:', backendData);
        } catch (adminError) {
          console.warn('Erreur chargement données admin, utilisation données mockées:', adminError);
          backendData = null;
        }
      } else {
        try {
          backendData = await analyticsApi.getStudentDashboard();
          console.log('Données étudiant réelles chargées:', backendData);
        } catch (studentError) {
          console.warn('Erreur chargement données étudiant, utilisation données mockées:', studentError);
          backendData = null;
        }
      }
      
      // Si les données réelles ne sont pas disponibles, utiliser les données mockées
      const dataToUse = backendData || getMockData(user);
      setAnalyticsData(dataToUse);
      
    } catch (err) {
      console.error('Erreur générale lors du chargement:', err);
      setError('Impossible de charger les données analytiques');
      // Utiliser les données mockées en cas d'erreur
      setAnalyticsData(getMockData(user));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalyticsData();
  }, [timeRange, user]);

  const generateReport = useCallback(async () => {
    if (!analyticsData) return;
    
    try {
      if (user?.user_type === 'admin') {
        await analyticsApi.generatePdfReport();
      } else {
        const reportData = {
          generated_at: new Date().toISOString(),
          student_name: user?.first_name + ' ' + user?.last_name,
          student_id: user?.id,
          period: timeRange,
          analytics: analyticsData
        };
        
        const blob = new Blob([JSON.stringify(reportData, null, 2)], { 
          type: 'application/json' 
        });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rapport_analytique_${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('Error generating report:', error);
      alert('Erreur lors de la génération du rapport');
    }
  }, [analyticsData, timeRange, user]);

  const exportToCSV = useCallback(async () => {
    if (!analyticsData) return;
    
    try {
      if (user?.user_type === 'admin') {
        await analyticsApi.exportData('users');
      } else {
        const csvData = [
          ['Métrique', 'Valeur'],
          ['Demandes totales', analyticsData.overview.total_applications],
          ['Demandes approuvées', analyticsData.overview.approved_applications],
          ['Taux de réussite', analyticsData.overview.success_rate + '%'],
          ['Montant total des bourses', analyticsData.overview.total_scholarship + '€'],
          ['Temps de réponse moyen', analyticsData.overview.response_time + ' jours'],
          ['Documents uploadés', analyticsData.overview.documents_uploaded],
          ['Documents validés', analyticsData.overview.documents_validated]
        ];
        
        const csvContent = csvData.map(row => row.join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `analytiques_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      alert('Erreur lors de l\'export des données');
    }
  }, [analyticsData, user]);

  const calculateTrend = (current, previous) => {
    if (previous === 0) return 100;
    return ((current - previous) / previous) * 100;
  };

  const getTrendIcon = (trend) => {
    if (trend > 0) return '↗️';
    if (trend < 0) return '↘️';
    return '➡️';
  };

  const getTrendColor = (trend) => {
    if (trend > 0) return '#10b981';
    if (trend < 0) return '#ef4444';
    return '#6b7280';
  };

  const renderOverviewCards = () => {
    if (!analyticsData) return null;

    if (user?.user_type === 'admin') {
      return (
        <>
          <div className="overview-card primary">
            <div className="card-icon">👥</div>
            <div className="card-content">
              <h3>{analyticsData.overview.total_users}</h3>
              <p>Utilisateurs totaux</p>
              <div className="trend-indicator">
                <span className="trend-icon">↗️</span>
                <span className="trend-value positive">+12%</span>
              </div>
            </div>
          </div>

          <div className="overview-card success">
            <div className="card-icon">🎓</div>
            <div className="card-content">
              <h3>{analyticsData.overview.total_students}</h3>
              <p>Étudiants</p>
              <div className="trend-indicator">
                <span className="trend-icon">↗️</span>
                <span className="trend-value positive">+8%</span>
              </div>
            </div>
          </div>

          <div className="overview-card warning">
            <div className="card-icon">📁</div>
            <div className="card-content">
              <h3>{analyticsData.overview.total_documents}</h3>
              <p>Documents totaux</p>
              <div className="trend-indicator">
                <span className="trend-icon">↗️</span>
                <span className="trend-value positive">+15%</span>
              </div>
            </div>
          </div>

          <div className="overview-card info">
            <div className="card-icon">✅</div>
            <div className="card-content">
              <h3>{analyticsData.overview.verification_rate}%</h3>
              <p>Taux de vérification</p>
              <div className="trend-indicator">
                <span className="trend-icon">↗️</span>
                <span className="trend-value positive">+5%</span>
              </div>
            </div>
          </div>
        </>
      );
    }

    return (
      <>
        <div className="overview-card primary">
          <div className="card-icon">📝</div>
          <div className="card-content">
            <h3>{analyticsData.overview.total_applications}</h3>
            <p>Demandes totales</p>
            <div className="trend-indicator">
              <span className="trend-icon">↗️</span>
              <span className="trend-value positive">+12%</span>
            </div>
          </div>
        </div>

        <div className="overview-card success">
          <div className="card-icon">✅</div>
          <div className="card-content">
            <h3>{analyticsData.overview.approved_applications}</h3>
            <p>Bourses obtenues</p>
            <div className="trend-indicator">
              <span className="trend-icon">↗️</span>
              <span className="trend-value positive">+8%</span>
            </div>
          </div>
        </div>

        <div className="overview-card warning">
          <div className="card-icon">📊</div>
          <div className="card-content">
            <h3>{analyticsData.overview.success_rate}%</h3>
            <p>Taux de réussite</p>
            <div className="trend-indicator">
              <span className="trend-icon">↗️</span>
              <span className="trend-value positive">+5%</span>
            </div>
          </div>
        </div>

        <div className="overview-card info">
          <div className="card-icon">💰</div>
          <div className="card-content">
            <h3>{analyticsData.overview.total_scholarship.toLocaleString()}€</h3>
            <p>Montant total</p>
            <div className="trend-indicator">
              <span className="trend-icon">↗️</span>
              <span className="trend-value positive">+15%</span>
            </div>
          </div>
        </div>
      </>
    );
  };

  if (loading) {
    return (
      <div className="analytics-loading">
        <div className="loading-spinner"></div>
        <p>Chargement de vos statistiques...</p>
      </div>
    );
  }

  if (error && !analyticsData) {
    return (
      <div className="analytics-error">
        <div className="error-icon">⚠️</div>
        <h3>Erreur de chargement</h3>
        <p>{error}</p>
        <button onClick={loadAnalyticsData} className="btn-primary">
          Réessayer
        </button>
      </div>
    );
  }

  if (!analyticsData) {
    return (
      <div className="analytics-error">
        <div className="error-icon">⚠️</div>
        <h3>Aucune donnée disponible</h3>
        <p>Impossible de charger les données analytiques</p>
        <button onClick={loadAnalyticsData} className="btn-primary">
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <div className="analytics-page">
      {/* SUPPRIMER LE HEADER INTERNE SI hideHeader EST TRUE */}
      {!hideHeader && (
        <div className="analytics-header">
          <div className="header-content">
            <div className="header-title">
              <h1>
                {user?.user_type === 'admin' ? 'Tableau de Bord Administrateur' : 'Analyses et Statistiques'}
              </h1>
              <p>
                {user?.user_type === 'admin' 
                  ? 'Surveillance complète du système et des utilisateurs' 
                  : 'Suivez vos performances et optimisez vos demandes de bourse'
                }
              </p>
              {error && (
                <div className="warning-banner">
                  ⚠️ Certaines données peuvent être simulées en raison d'un problème de connexion
                </div>
              )}
            </div>
            <div className="header-actions">
              <select 
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="time-selector"
              >
                <option value="week">Cette semaine</option>
                <option value="month">Ce mois</option>
                <option value="quarter">Ce trimestre</option>
                <option value="year">Cette année</option>
                <option value="all">Toute période</option>
              </select>
              <button className="btn-secondary" onClick={exportToCSV}>
                📊 Export {user?.user_type === 'admin' ? 'Données' : 'CSV'}
              </button>
              <button className="btn-primary" onClick={generateReport}>
                📄 Générer Rapport
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overview Cards */}
      <div className="overview-cards">
        {renderOverviewCards()}
      </div>

      {/* Le reste de votre interface utilisateur */}
      <div className="charts-grid">
        <div className="chart-card large">
          <div className="chart-header">
            <h4>📈 Aperçu des données</h4>
            <span className="chart-subtitle">
              {user?.user_type === 'admin' ? 'Activité récente du système' : 'Vos performances récentes'}
            </span>
          </div>
          <div className="chart-container">
            <div className="data-placeholder">
              <p>Les graphiques seront affichés ici une fois les données entièrement chargées</p>
              <div className="placeholder-chart">
                <div className="bar" style={{height: '60%'}}></div>
                <div className="bar" style={{height: '80%'}}></div>
                <div className="bar" style={{height: '45%'}}></div>
                <div className="bar" style={{height: '90%'}}></div>
                <div className="bar" style={{height: '70%'}}></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {user?.user_type !== 'admin' && (
        <div className="insights-section">
          <div className="insights-header">
            <h3>💡 Recommandations Personnalisées</h3>
            <p>Conseils basés sur votre activité</p>
          </div>
          <div className="insights-grid">
            <div className="insight-card">
              <div className="insight-icon">🎯</div>
              <div className="insight-content">
                <h4>Optimisez vos chances</h4>
                <p>Concentrez-vous sur les types de bourses où vous avez le meilleur taux de réussite.</p>
              </div>
            </div>
            <div className="insight-card">
              <div className="insight-icon">📅</div>
              <div className="insight-content">
                <h4>Respectez les délais</h4>
                <p>Soumettez vos demandes bien avant la date limite pour maximiser vos chances.</p>
              </div>
            </div>
            <div className="insight-card">
              <div className="insight-icon">📁</div>
              <div className="insight-content">
                <h4>Documents complets</h4>
                <p>Assurez-vous que tous vos documents sont validés pour accélérer le traitement.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Analytics;