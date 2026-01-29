// src/components/Dashboard.js - VERSION COMPLÈTEMENT CORRIGÉE
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import './Dashboard.css';
import Chatbot from './Chatbot';

// ============================================================================
// HOOKS PERSONNALISÉS
// ============================================================================

// Hook theme avancé
const useTheme = () => {
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('student-theme');
    if (savedTheme) return savedTheme;
    
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    localStorage.setItem('student-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback((newTheme) => {
    setTheme(newTheme || (prev => prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggleTheme };
};

// Hook pour les données du dashboard avec données réelles
const useDashboardData = () => {
  const [dashboardData, setDashboardData] = useState({
    stats: null,
    notifications: [],
    recentActivity: [],
    documents: [],
    applications: [],
    analytics: null
  });
  
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState(null);

  const loadStudentData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Charger les données réelles depuis l'API
      const [statsResponse, notificationsResponse, documentsResponse, applicationsResponse] = await Promise.all([
        api.get('/users/student/stats/'),
        api.get('/users/student/notifications/'),
        api.get('/users/documents/'),
        api.get('/users/applications/')
      ]);

      // === CORRECTION : Forcer le rechargement des applications ===
      const applications = applicationsResponse.data || [];
      
      // Calculer les statistiques réelles basées sur les applications
      const totalApplications = applications.length;
      const approvedApplications = applications.filter(app => 
        app.status === 'approved' || app.status === 'accepted'
      ).length;
      const pendingApplications = applications.filter(app => 
        app.status === 'pending' || app.status === 'submitted' || app.status === 'under_review'
      ).length;
      const rejectedApplications = applications.filter(app => 
        app.status === 'rejected' || app.status === 'denied'
      ).length;
      
      // Calculer le montant réel des bourses obtenues
      const scholarshipAmount = applications
        .filter(app => app.status === 'approved' || app.status === 'accepted')
        .reduce((total, app) => total + (app.final_amount || app.amount_requested || 0), 0);

      // Calculer le taux de réussite réel
      const successRate = totalApplications > 0 ? (approvedApplications / totalApplications) * 100 : 0;

      // Formater les données pour le dashboard
      const formattedData = {
        stats: {
          ...statsResponse.data,
          total_applications: totalApplications,
          approved_applications: approvedApplications,
          pending_applications: pendingApplications,
          rejected_applications: rejectedApplications,
          scholarship_amount: scholarshipAmount,
          success_rate: Math.round(successRate * 10) / 10 // Arrondir à 1 décimale
        },
        notifications: notificationsResponse.data.recent || [],
        recentActivity: notificationsResponse.data.recent?.slice(0, 5) || [],
        documents: documentsResponse.data || [],
        applications: applications, // ← S'assurer que c'est bien assigné
        analytics: null
      };

      setDashboardData(formattedData);
      setUnreadCount(notificationsResponse.data.unread_count || 0);

    } catch (error) {
      console.error('Error loading student data:', error);
      setError('Erreur lors du chargement des données');
      
      // Données de secours en cas d'erreur
      setDashboardData(prev => ({
        ...prev,
        stats: getFallbackStats()
      }));
    } finally {
      setLoading(false);
    }
  }, []);

  const getFallbackStats = () => ({
    total_applications: 0,
    approved_applications: 0,
    pending_applications: 0,
    rejected_applications: 0,
    scholarship_amount: 0,
    success_rate: 0,
    documents_uploaded: 0,
    documents_pending: 0,
    dossier_completion: 0,
    documents_validated: 0
  });

  // Gestion des notifications avec appels API réels
  const markNotificationAsRead = useCallback(async (notificationId) => {
    try {
      await api.post(`/users/student/notifications/${notificationId}/read/`);
      
      setDashboardData(prev => ({
        ...prev,
        notifications: prev.notifications.filter(n => n.id !== notificationId)
      }));
      setUnreadCount(prev => prev - 1);
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    try {
      await api.post('/users/student/notifications/read-all/');
      
      setDashboardData(prev => ({
        ...prev,
        notifications: prev.notifications.map(n => ({ ...n, is_read: true }))
      }));
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  }, []);

  // Fonction pour calculer les tendances réelles
  const calculateTrends = useCallback((currentStats, previousStats) => {
    if (!previousStats) return { direction: 'neutral', value: '0%' };
    
    const current = currentStats || 0;
    const previous = previousStats || 0;
    
    if (previous === 0) return { direction: 'positive', value: '+100%' };
    
    const change = ((current - previous) / previous) * 100;
    const direction = change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral';
    
    return {
      direction,
      value: `${change > 0 ? '+' : ''}${Math.round(change)}%`
    };
  }, []);

  return {
    dashboardData,
    loading,
    unreadCount,
    error,
    loadStudentData,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    calculateTrends,
    setDashboardData // ← CORRECTION : Ajouter setDashboardData aux retours
  };
};

// ============================================================================
// COMPOSANTS DE BASE
// ============================================================================

// Composant de carte interactive
const InteractiveCard = ({ children, className = '', onClick, elevation = 1 }) => {
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);
  const cardRef = useRef();

  const handleMouseMove = (e) => {
    if (!cardRef.current) return;
    
    const rect = cardRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    setMousePosition({ x, y });
  };

  const style = {
    '--mouse-x': `${mousePosition.x}%`,
    '--mouse-y': `${mousePosition.y}%`
  };

  return (
    <div
      ref={cardRef}
      className={`interactive-card elevation-${elevation} ${className} ${isHovered ? 'hovered' : ''}`}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onMouseMove={handleMouseMove}
      style={style}
    >
      <div className="card-glow"></div>
      <div className="card-content">
        {children}
      </div>
    </div>
  );
};

// ============================================================================
// COMPOSANTS DE MÉTRIQUES ET ACTIONS
// ============================================================================

// Composant de carte de métrique premium
const PremiumMetricCard = React.memo(({ 
  title, 
  value, 
  trend, 
  icon, 
  type, 
  comparison, 
  onClick,
  format = 'number',
  secondaryValue,
  status = 'normal'
}) => {
  const formatValue = (val) => {
    if (format === 'percentage') return `${val}%`;
    if (format === 'currency') return `${val?.toLocaleString() || '0'}`;
    return val?.toLocaleString() || '0';
  };

  return (
    <InteractiveCard className={`metric-card-premium ${type} status-${status}`} onClick={onClick} elevation={2}>
      <div className="metric-header-premium">
        <div className="metric-main-premium">
          <div className="metric-title-premium">{title}</div>
          <div className="metric-value-container-premium">
            <div className="metric-value-premium">{formatValue(value)}</div>
            {secondaryValue && (
              <div className="metric-secondary-value-premium">{formatValue(secondaryValue)}</div>
            )}
          </div>
          <div className="metric-trend-premium">
            <span className={`trend-indicator-premium ${trend?.direction || 'neutral'}`}>
              {trend?.direction === 'positive' ? '↗' : 
               trend?.direction === 'negative' ? '↘' : '→'}
              {trend?.value || '0%'}
            </span>
            <span className="metric-comparison-premium">{comparison}</span>
          </div>
        </div>
        <div className="metric-icon-wrapper-premium">
          <div className="metric-icon-premium">{icon}</div>
          {status !== 'normal' && <div className={`status-dot-premium ${status}`}></div>}
        </div>
      </div>
      
      <div className="metric-footer-premium">
        <div className="progress-indicator-premium">
          <div 
            className="progress-bar-premium"
            style={{ width: `${Math.min((value / 100) * 100, 100)}%` }}
          ></div>
        </div>
      </div>
    </InteractiveCard>
  );
});

// Composant de carte d'action premium
const PremiumActionCard = React.memo(({ 
  title, 
  description, 
  icon, 
  variant = 'primary',
  count,
  onClick,
  disabled = false,
  progress,
  estimatedTime,
  priority = 'medium'
}) => (
  <InteractiveCard 
    className={`action-card-premium ${variant} ${disabled ? 'disabled' : ''} priority-${priority}`}
    onClick={disabled ? undefined : onClick}
    elevation={1}
  >
    <div className="action-background-premium"></div>
    <div className="action-content-premium">
      <div className="action-icon-premium">{icon}</div>
      <div className="action-text-premium">
        <h4>{title}</h4>
        <p>{description}</p>
        {estimatedTime && (
          <div className="action-meta-info-premium">
            <span className="estimated-time-premium">⏱️ {estimatedTime}</span>
          </div>
        )}
      </div>
      <div className="action-meta-premium">
        {count > 0 && <span className="action-count-premium">{count}</span>}
        {progress !== undefined && (
          <div className="action-progress-premium">
            <div className="progress-circle-premium">
              <svg width="32" height="32" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" fill="none"
                  strokeDasharray="62.8" strokeDashoffset={62.8 - (62.8 * progress) / 100} />
              </svg>
              <span>{progress}%</span>
            </div>
          </div>
        )}
        <div className="action-arrow-premium">→</div>
      </div>
    </div>
  </InteractiveCard>
));

// Composant d'élément de notification premium
const PremiumNotificationItem = React.memo(({ notification, onMarkAsRead }) => {
  const getNotificationIcon = (type) => {
    const icons = {
      'document_verified': '✅',
      'document_rejected': '❌',
      'application_approved': '🎓',
      'application_rejected': '📝',
      'application_under_review': '🔍',
      'system_alert': '🔔',
      'new_application': '📋',
      'application_submitted': '🚀',
      'application_info_request': 'ℹ️' // NOUVEAU : pour les demandes d'infos
    };
    return icons[type] || '🔔';
  };

  const formatTimeAgo = (createdAt) => {
    if (!createdAt) return 'Récemment';
    
    const date = new Date(createdAt);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'À l\'instant';
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    if (diffHours < 24) return `Il y a ${diffHours} h`;
    if (diffDays < 7) return `Il y a ${diffDays} j`;
    
    return date.toLocaleDateString('fr-FR');
  };

  return (
    <InteractiveCard className={`notification-item-premium ${notification.is_read ? 'read' : 'unread'} priority-${notification.priority || 'medium'}`} elevation={1}>
      <div className="notification-indicator-premium"></div>
      <div className="notification-icon-premium">
        {getNotificationIcon(notification.notification_type)}
        {notification.is_important && <div className="priority-badge-premium">!</div>}
      </div>
      <div className="notification-content-premium">
        <div className="notification-header-premium">
          <h5>{notification.title}</h5>
          <div className="notification-meta-premium">
            <span className="notification-time-premium">
              {formatTimeAgo(notification.created_at)}
            </span>
            {notification.category && (
              <span className="notification-category-premium">{notification.category}</span>
            )}
          </div>
        </div>
        <p>{notification.message}</p>
        <div className="notification-tags-premium">
          {notification.related_document && (
            <span className="tag-premium document">Document</span>
          )}
          {notification.related_application && (
            <span className="tag-premium student">Candidature</span>
          )}
          {notification.is_important && (
            <span className="tag-premium urgency">Important</span>
          )}
        </div>
      </div>
      <div className="notification-actions-premium">
        {!notification.is_read && (
          <button 
            className="btn-mark-read-premium"
            onClick={(e) => {
              e.stopPropagation();
              onMarkAsRead(notification.id);
            }}
            aria-label="Marquer comme lu"
          >
            <span>✓</span>
          </button>
        )}
      </div>
    </InteractiveCard>
  );
});

// ============================================================================
// COMPOSANTS D'INTERFACE UTILISATEUR
// ============================================================================

// Toggle de thème AMÉLIORÉ
const ThemeToggle = React.memo(({ theme, toggleTheme }) => (
  <div className="theme-toggle-container">
    <button 
      className="theme-toggle advanced"
      onClick={() => toggleTheme()}
      aria-label={`Passer en mode ${theme === 'dark' ? 'clair' : 'sombre'}`}
      title={`Basculer en mode ${theme === 'dark' ? 'clair' : 'sombre'}`}
    >
      <div className="theme-toggle-track">
        <div className="theme-toggle-thumb">
          {theme === 'dark' ? '🌙' : '☀️'}
        </div>
      </div>
      <span className="theme-label">
        {theme === 'dark' ? 'Mode Sombre' : 'Mode Clair'}
      </span>
    </button>
  </div>
));

// Toggle de mode de vue
const ViewModeToggle = React.memo(({ mode, onModeChange }) => (
  <div className="view-mode-toggle">
    <button 
      className={`view-mode-btn ${mode === 'grid' ? 'active' : ''}`}
      onClick={() => onModeChange('grid')}
      aria-label="Vue grille"
      title="Vue grille"
    >
      ⏹️
    </button>
    <button 
      className={`view-mode-btn ${mode === 'list' ? 'active' : ''}`}
      onClick={() => onModeChange('list')}
      aria-label="Vue liste"
      title="Vue liste"
    >
      ☰
    </button>
    <button 
      className={`view-mode-btn ${mode === 'compact' ? 'active' : ''}`}
      onClick={() => onModeChange('compact')}
      aria-label="Vue compacte"
      title="Vue compacte"
    >
      ⬜
    </button>
  </div>
));

// Composant de recherche fonctionnel
const SearchComponent = React.memo(({ searchQuery, onSearchChange, onSearchSubmit, searchResults, onSearchResultClick }) => {
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchRef = useRef(null);

  // Fermer les résultats de recherche quand on clique ailleurs
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSearchFocused(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onSearchSubmit(searchQuery);
      setIsSearchFocused(false);
    }
  };

  const handleResultClick = (result) => {
    onSearchResultClick(result);
    setIsSearchFocused(false);
  };

  return (
    <div className="search-component" ref={searchRef}>
      <form onSubmit={handleSearchSubmit} className="search-form">
        <div className="search-container">
          <input
            type="text"
            placeholder="Rechercher dans CampusBourses..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            className="search-input"
          />
          <button type="submit" className="search-button" aria-label="Rechercher">
            <span className="search-icon">🔍</span>
          </button>
        </div>
      </form>

      {/* Résultats de recherche */}
      {isSearchFocused && searchQuery && (
        <div className="search-results-dropdown">
          {searchResults.length > 0 ? (
            <>
              <div className="search-results-header">
                <span className="results-count">
                  {searchResults.length} résultat{searchResults.length > 1 ? 's' : ''} trouvé{searchResults.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="search-results-list">
                {searchResults.map((result, index) => (
                  <div
                    key={`${result.type}-${result.id || index}`}
                    className="search-result-item"
                    onClick={() => handleResultClick(result)}
                  >
                    <div className="result-icon">{result.icon}</div>
                    <div className="result-content">
                      <div className="result-title">{result.title}</div>
                      <div className="result-description">{result.description}</div>
                      <div className="result-type">{result.type}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="search-no-results">
              <div className="no-results-icon">🔍</div>
              <div className="no-results-text">
                <div className="no-results-title">Aucun résultat trouvé</div>
                <div className="no-results-description">
                  Essayez avec d'autres termes de recherche
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

// ============================================================================
// SECTIONS DU DASHBOARD
// ============================================================================

// Section des métriques principales
const MetricsSection = ({ metrics, viewMode, onViewModeChange }) => (
  <section className="metrics-section advanced">
    <div className="section-header-premium">
      <h2>Mes Indicateurs</h2>
      <div className="section-actions-premium">
        <span className="last-updated-premium">
          Mis à jour: {new Date().toLocaleTimeString('fr-FR', { 
            hour: '2-digit', 
            minute: '2-digit' 
          })}
        </span>
        <ViewModeToggle mode={viewMode} onModeChange={onViewModeChange} />
      </div>
    </div>
    <div className={`metrics-grid-premium view-${viewMode}`}>
      {metrics.map(metric => (
        <PremiumMetricCard 
          key={metric.key}
          title={metric.title}
          value={metric.value}
          trend={metric.trend}
          icon={metric.icon}
          type={metric.type}
          comparison={metric.comparison}
          status={metric.status}
          onClick={metric.onClick}
          format={metric.format}
          secondaryValue={metric.secondaryValue}
        />
      ))}
    </div>
  </section>
);

// Section des actions rapides
const ActionsSection = ({ actions, viewMode }) => (
  <section className="actions-section advanced">
    <div className="section-header-premium">
      <h3>Actions Rapides</h3>
      <span className="section-subtitle">Accès direct aux fonctionnalités principales</span>
    </div>
    <div className={`actions-grid-premium view-${viewMode}`}>
      {actions.map(action => (
        <PremiumActionCard 
          key={action.key}
          title={action.title}
          description={action.description}
          icon={action.icon}
          variant={action.variant}
          count={action.count}
          progress={action.progress}
          estimatedTime={action.estimatedTime}
          priority={action.priority}
          onClick={action.onClick}
          disabled={action.disabled}
        />
      ))}
    </div>
  </section>
);

// Section des notifications
const NotificationsSection = ({ 
  notifications, 
  unreadCount, 
  viewMode, 
  onMarkAllAsRead, 
  onMarkAsRead 
}) => (
  <section className="activity-section-premium">
    <div className="section-header-premium">
      <div className="section-title-group-premium">
        <h3>Notifications Récentes</h3>
        <span className="activity-count-premium">{unreadCount} non lues</span>
      </div>
      <div className="section-actions-premium">
        {unreadCount > 0 && (
          <button 
            className="btn-mark-all-premium"
            onClick={onMarkAllAsRead}
          >
            <span>✓</span>
            Tout marquer comme lu
          </button>
        )}
      </div>
    </div>
    <div className={`activity-list-premium view-${viewMode}`}>
      {notifications.length > 0 ? (
        notifications.map((notification) => (
          <PremiumNotificationItem 
            key={notification.id} 
            notification={notification} 
            onMarkAsRead={onMarkAsRead}
          />
        ))
      ) : (
        <InteractiveCard className="empty-state-premium" elevation={1}>
          <div className="empty-icon-premium">🎉</div>
          <h4>Tout est à jour !</h4>
          <p>Aucune nouvelle notification pour le moment.</p>
        </InteractiveCard>
      )}
    </div>
  </section>
);


// ============================================================================
// COMPOSANT PRINCIPAL DASHBOARD
// ============================================================================

const Dashboard = ({ user, onLogout }) => {
  const { theme, toggleTheme } = useTheme();
  const {
    dashboardData,
    loading,
    unreadCount,
    error,
    loadStudentData,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    calculateTrends,
    setDashboardData // ← CORRECTION : Récupérer setDashboardData du hook
  } = useDashboardData();
  
  const [activeTab, setActiveTab] = useState('overview');
  const [timeRange, setTimeRange] = useState('mois');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [viewMode, setViewMode] = useState('grid');
  const [previousStats, setPreviousStats] = useState(null);
  const navigate = useNavigate();

  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  // === NOUVEAU : Fonction de rafraîchissement forcé ===
  const handleForceRefresh = useCallback(() => {
    loadStudentData();
    // Forcer aussi le rafraîchissement des applications
    api.get('/users/applications/')
      .then(response => {
        setDashboardData(prev => ({
          ...prev,
          applications: response.data
        }));
      })
      .catch(error => {
        console.error('Error refreshing applications:', error);
      });
  }, [loadStudentData, setDashboardData]); // ← CORRECTION : Ajouter setDashboardData aux dépendances

  // Sauvegarder les stats précédentes pour calculer les tendances
  useEffect(() => {
    if (dashboardData.stats && !previousStats) {
      setPreviousStats(dashboardData.stats);
    }
  }, [dashboardData.stats, previousStats]);

  // Navigation directe vers les pages existantes
  const handleNavigation = useCallback((path) => {
    navigate(path);
  }, [navigate]);

  // Navigation directe dans la sidebar
  const handleSidebarNavigation = useCallback((tabId) => {
    if (tabId === 'applications') {
      handleNavigation('/applications');
    } else if (tabId === 'documents') {
      handleNavigation('/documents');
    } else if (tabId === 'notifications') {
      handleNavigation('/notifications');
    } else if (tabId === 'analytics') {
      handleNavigation('/analytics');
    } else {
      setActiveTab(tabId);
    }
  }, [handleNavigation]);

  // Chargement initial des données
  useEffect(() => {
    loadStudentData();
    
    const interval = setInterval(() => {
      loadStudentData();
    }, 30000); // Actualisation automatique toutes les 30 secondes
    
    return () => clearInterval(interval);
  }, [loadStudentData]);

  // Fonction de recherche dans CampusBourses
  const performSearch = useCallback((query) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    const lowerQuery = query.toLowerCase();
    const results = [];

    // Recherche dans les applications
    dashboardData.applications?.forEach(app => {
      if (app.title?.toLowerCase().includes(lowerQuery) || 
          app.description?.toLowerCase().includes(lowerQuery) ||
          app.scholarship_type_display?.toLowerCase().includes(lowerQuery)) {
        results.push({
          id: app.id,
          type: 'Demande de bourse',
          title: app.title,
          description: `Statut: ${app.status}`,
          icon: '📝',
          action: () => handleNavigation('/applications')
        });
      }
    });

    // Recherche dans les notifications
    dashboardData.notifications?.forEach(notif => {
      if (notif.title?.toLowerCase().includes(lowerQuery) || 
          notif.message?.toLowerCase().includes(lowerQuery)) {
        results.push({
          id: notif.id,
          type: 'Notification',
          title: notif.title,
          description: notif.message.substring(0, 100) + '...',
          icon: '🔔',
          action: () => {
            markNotificationAsRead(notif.id);
            handleNavigation('/notifications');
          }
        });
      }
    });

    // Recherche dans les documents
    dashboardData.documents?.forEach(doc => {
      if (doc.name?.toLowerCase().includes(lowerQuery) || 
          doc.type?.toLowerCase().includes(lowerQuery)) {
        results.push({
          id: doc.id,
          type: 'Document',
          title: doc.name,
          description: `Type: ${doc.type}`,
          icon: '📁',
          action: () => handleNavigation('/documents')
        });
      }
    });

    // Recherche dans les actions rapides
    const searchActions = [
      { id: 'applications', title: 'Mes Demandes', description: 'Voir toutes mes demandes de bourse', icon: '📝' },
      { id: 'documents', title: 'Mes Documents', description: 'Gérer mes documents', icon: '📁' },
      { id: 'notifications', title: 'Notifications', description: 'Voir toutes mes notifications', icon: '🔔' },
      { id: 'analytics', title: 'Statistiques', description: 'Analyser mes performances', icon: '📊' },
      { id: 'new-application', title: 'Nouvelle Demande', description: 'Créer une nouvelle demande', icon: '📋' }
    ];

    searchActions.forEach(action => {
      if (action.title.toLowerCase().includes(lowerQuery) || 
          action.description.toLowerCase().includes(lowerQuery)) {
        results.push({
          id: action.id,
          type: 'Action',
          title: action.title,
          description: action.description,
          icon: action.icon,
          action: () => {
            if (action.id === 'new-application') {
              handleNavigation('/applications?new=true');
            } else {
              handleNavigation(`/${action.id}`);
            }
          }
        });
      }
    });

    setSearchResults(results.slice(0, 10)); // Limiter à 10 résultats
  }, [dashboardData, handleNavigation, markNotificationAsRead]);

  // Mettre à jour les résultats de recherche quand la requête change
  useEffect(() => {
    performSearch(searchQuery);
  }, [searchQuery, performSearch]);

  const handleSearchChange = (query) => {
    setSearchQuery(query);
  };

  const handleSearchSubmit = (query) => {
    console.log('Recherche soumise:', query);
    if (searchResults.length > 0) {
      // Naviguer vers le premier résultat
      searchResults[0].action();
    }
  };

  const handleSearchResultClick = (result) => {
    result.action();
    setSearchQuery('');
  };

  // Données pour les composants - BASÉES SUR LES DONNÉES RÉELLES
  const premiumMetricCardsData = useMemo(() => {
    const stats = dashboardData.stats;
    
    return [
      {
        key: 'applications',
        title: 'DEMANDES TOTALES',
        value: stats?.total_applications || 0,
        trend: calculateTrends(stats?.total_applications, previousStats?.total_applications),
        icon: '📝',
        type: 'applications',
        comparison: 'toutes périodes',
        status: 'normal',
        onClick: () => handleNavigation('/applications')
      },
      {
        key: 'approved',
        title: 'BOURSES OBTENUES',
        value: stats?.approved_applications || 0,
        trend: calculateTrends(stats?.approved_applications, previousStats?.approved_applications),
        icon: '✅',
        type: 'success',
        comparison: 'montant total',
        secondaryValue: stats?.scholarship_amount || 0,
        format: 'currency',
        status: stats?.approved_applications > 0 ? 'positive' : 'normal',
        onClick: () => handleNavigation('/applications')
      },
      {
        key: 'pending',
        title: 'EN ATTENTE',
        value: stats?.pending_applications || 0,
        trend: calculateTrends(stats?.pending_applications, previousStats?.pending_applications),
        icon: '⏳',
        type: 'warning',
        comparison: 'en revue',
        status: stats?.pending_applications > 0 ? 'warning' : 'normal',
        onClick: () => handleNavigation('/applications')
      },
      {
        key: 'success-rate',
        title: 'TAUX DE RÉUSSITE',
        value: stats?.success_rate || 0,
        trend: calculateTrends(stats?.success_rate, previousStats?.success_rate),
        icon: '📊',
        type: 'info',
        comparison: 'moyenne',
        format: 'percentage',
        status: (stats?.success_rate || 0) >= 50 ? 'positive' : 
                (stats?.success_rate || 0) >= 25 ? 'warning' : 'negative',
        onClick: () => handleNavigation('/analytics')
      },
      {
        key: 'documents',
        title: 'DOCUMENTS',
        value: stats?.documents_uploaded || 0,
        trend: calculateTrends(stats?.documents_uploaded, previousStats?.documents_uploaded),
        icon: '📁',
        type: 'documents',
        comparison: 'uploadés',
        status: 'normal',
        onClick: () => handleNavigation('/documents')
      },
      {
        key: 'notifications',
        title: 'NOTIFICATIONS',
        value: unreadCount,
        trend: calculateTrends(unreadCount, previousStats?.unreadCount),
        icon: '🔔',
        type: 'alerts',
        comparison: 'non lues',
        status: unreadCount > 5 ? 'warning' : 'normal',
        onClick: () => handleNavigation('/notifications')
      }
    ];
  }, [dashboardData.stats, unreadCount, previousStats, calculateTrends, handleNavigation]);

  const premiumActionsData = useMemo(() => {
    const stats = dashboardData.stats;
    const hasPendingDocuments = (stats?.documents_pending || 0) > 0;
    const hasPendingApplications = (stats?.pending_applications || 0) > 0;
    const applicationSuccessRate = stats?.total_applications > 0 ? 
      (stats?.approved_applications / stats?.total_applications) * 100 : 0;

    return [
      {
        key: 'new-application',
        title: 'Nouvelle Demande',
        description: 'Déposer une nouvelle demande de bourse',
        icon: '📋',
        variant: 'primary',
        estimatedTime: '10-15 min',
        priority: 'high',
        onClick: () => handleNavigation('/demande-bourse')
      },
      {
        key: 'chatbot',
        title: 'Chatbot Bourses',
        description: 'Poser vos questions sur les bourses et documents',
        icon: '🤖',
        variant: 'info',
        priority: 'high',
        onClick: () => handleNavigation('/chatbot')
      },
      {
        key: 'documents',
        title: 'Mes Documents',
        description: 'Gérer mes documents et pièces justificatives',
        icon: '📁',
        variant: hasPendingDocuments ? 'warning' : 'success',
        count: stats?.documents_pending,
        progress: stats?.dossier_completion,
        estimatedTime: '5-10 min',
        priority: hasPendingDocuments ? 'high' : 'medium',
        onClick: () => handleNavigation('/documents')
      },
      {
        key: 'applications',
        title: 'Mes Demandes',
        description: 'Suivre l\'état de mes demandes de bourse',
        icon: '📝',
        variant: hasPendingApplications ? 'info' : 'success',
        count: stats?.pending_applications,
        progress: Math.min(applicationSuccessRate, 100),
        estimatedTime: '2-3 min',
        priority: hasPendingApplications ? 'medium' : 'low',
        onClick: () => handleNavigation('/applications')
      },
      {
        key: 'analytics',
        title: 'Mes Statistiques',
        description: 'Analyser mes performances et statistiques',
        icon: '📈',
        variant: 'secondary',
        progress: stats?.dossier_completion || 0,
        estimatedTime: '1-2 min',
        priority: 'low',
        onClick: () => handleNavigation('/analytics')
      }
    ];
  }, [dashboardData.stats, handleNavigation]);

  // Rendu du contenu des onglets
  const renderTabContent = () => {
    switch (activeTab) {
      case 'notifications':
        return (
          <div className="tab-content-premium">
            <div className="content-header-premium">
              <h2>Mes Notifications</h2>
              <p>Vos alertes et activités récentes</p>
            </div>
            
            <div className="notifications-full-section-premium">
              <div className="notifications-header-premium">
                <h3>Toutes les Notifications</h3>
                <div className="notifications-actions-premium">
                  {unreadCount > 0 && (
                    <button 
                      className="btn-mark-all-premium"
                      onClick={markAllNotificationsAsRead}
                    >
                      <span>✓</span>
                      Tout marquer comme lu
                    </button>
                  )}
                </div>
              </div>
              
              <div className={`activity-list-premium view-${viewMode}`}>
                {dashboardData.notifications.length > 0 ? (
                  dashboardData.notifications.map((notification) => (
                    <PremiumNotificationItem 
                      key={notification.id} 
                      notification={notification} 
                      onMarkAsRead={markNotificationAsRead}
                    />
                  ))
                ) : (
                  <InteractiveCard className="empty-state-premium" elevation={1}>
                    <div className="empty-icon-premium">📋</div>
                    <h4>Aucune notification</h4>
                    <p>Vous n'avez aucune notification dans l'historique</p>
                  </InteractiveCard>
                )}
              </div>
            </div>
          </div>
        );
      
      case 'analytics':
        return (
          <div className="tab-content-premium">
            <div className="content-header-premium">
              <h2>Analyses et Statistiques</h2>
              <p>Statistiques détaillées de vos activités</p>
            </div>
            
            <div className="analytics-controls-premium">
              <div className="analytics-actions-premium">
                <button 
                  className="btn-primary large"
                  onClick={async () => {
                    try {
                      const response = await api.get('/users/student/analytics/');
                      console.log('Données analytiques:', response.data);
                      alert('Données analytiques chargées avec succès!');
                    } catch (error) {
                      console.error('Erreur chargement analytics:', error);
                      alert('Erreur lors du chargement des données analytiques');
                    }
                  }}
                >
                  📊 Charger Analytics Complets
                </button>
              </div>
            </div>

            <div className="analytics-grid-premium">
              <InteractiveCard className="analytics-card-premium" elevation={2}>
                <h4>📈 Vue d'ensemble des Candidatures</h4>
                <div className="analytics-stats-premium">
                  <div className="analytics-stat-premium">
                    <span className="stat-value-premium">
                      {dashboardData.stats?.total_applications || 0}
                    </span>
                    <span className="stat-label-premium">Total Demandes</span>
                  </div>
                  <div className="analytics-stat-premium">
                    <span className="stat-value-premium">
                      {dashboardData.stats?.approved_applications || 0}
                    </span>
                    <span className="stat-label-premium">Approuvées</span>
                  </div>
                  <div className="analytics-stat-premium">
                    <span className="stat-value-premium">
                      {dashboardData.stats?.success_rate || 0}%
                    </span>
                    <span className="stat-label-premium">Taux Réussite</span>
                  </div>
                </div>
              </InteractiveCard>

              <InteractiveCard className="analytics-card-premium" elevation={2}>
                <h4>💰 Bourses Obtenues</h4>
                <div className="scholarship-stats-premium">
                  <div className="scholarship-stat-premium">
                    <span className="scholarship-label-premium">Montant Total</span>
                    <span className="scholarship-value-premium">
                      {dashboardData.stats?.scholarship_amount?.toLocaleString() || '0'}
                    </span>
                  </div>
                  <div className="scholarship-stat-premium">
                    <span className="scholarship-label-premium">Bourses Obtenues</span>
                    <span className="scholarship-value-premium">
                      {dashboardData.stats?.approved_applications || 0}
                    </span>
                  </div>
                  <div className="scholarship-stat-premium">
                    <span className="scholarship-label-premium">Moyenne par Bourse</span>
                    <span className="scholarship-value-premium">
                      {dashboardData.stats?.approved_applications > 0 ? 
                        Math.round(dashboardData.stats.scholarship_amount / dashboardData.stats.approved_applications).toLocaleString() : '0'}
                    </span>
                  </div>
                </div>
              </InteractiveCard>

              <InteractiveCard className="analytics-card-premium" elevation={2}>
                <h4>📊 Performance Académique</h4>
                <div className="performance-metrics-premium">
                  <div className="performance-item-premium">
                    <span className="performance-label-premium">Complétion Dossier</span>
                    <span className="performance-value-premium">
                      {dashboardData.stats?.dossier_completion || 0}%
                    </span>
                  </div>
                  <div className="performance-item-premium">
                    <span className="performance-label-premium">Documents Validés</span>
                    <span className="performance-value-premium">
                      {dashboardData.stats?.documents_validated || 0}/{dashboardData.stats?.documents_uploaded || 0}
                    </span>
                  </div>
                  <div className="performance-item-premium">
                    <span className="performance-label-premium">Taux de Réussite</span>
                    <span className="performance-value-premium">
                      {dashboardData.stats?.success_rate || 0}%
                    </span>
                  </div>
                </div>
              </InteractiveCard>

              <InteractiveCard className="analytics-card-premium" elevation={2}>
                <h4>📋 État des Documents</h4>
                <div className="document-stats-premium">
                  <div className="document-stat-premium">
                    <span className="document-label-premium">Total Uploadés</span>
                    <span className="document-value-premium">
                      {dashboardData.stats?.documents_uploaded || 0}
                    </span>
                  </div>
                  <div className="document-stat-premium">
                    <span className="document-label-premium">En Attente</span>
                    <span className="document-value-premium">
                      {dashboardData.stats?.documents_pending || 0}
                    </span>
                  </div>
                  <div className="document-stat-premium">
                    <span className="document-label-premium">Validés</span>
                    <span className="document-value-premium">
                      {dashboardData.stats?.documents_validated || 0}
                    </span>
                  </div>
                </div>
              </InteractiveCard>
            </div>
          </div>
        );
      
      case 'overview':
      default:
        return (
          <div className={`overview-grid-premium view-${viewMode}`}>
            {error && (
              <div className="error-banner-premium">
                <span className="error-icon">⚠️</span>
                {error}
                <button className="error-retry" onClick={loadStudentData}>
                  Réessayer
                </button>
                {/* NOUVEAU : Bouton de rafraîchissement forcé */}
                <button className="error-retry" onClick={handleForceRefresh}>
                  🔄 Actualiser tout
                </button>
              </div>
            )}
            
            <MetricsSection 
              metrics={premiumMetricCardsData} 
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />
            <ActionsSection 
              actions={premiumActionsData} 
              viewMode={viewMode} 
            />
            <NotificationsSection 
              notifications={dashboardData.notifications}
              unreadCount={unreadCount}
              viewMode={viewMode}
              onMarkAllAsRead={markAllNotificationsAsRead}
              onMarkAsRead={markNotificationAsRead}
            />

          </div>
        );
    }
  };

  // Écran de chargement
  if (loading && !dashboardData.stats) {
    return (
      <div className={`loading-screen mega-advanced ${theme}`} data-theme={theme}>
        <div className="loading-content">
          <div className="loading-animation">
            <div className="loading-logo">
              <div className="logo-shape animated">🎓</div>
            </div>
            <div className="loading-bars advanced">
              <div className="loading-bar"></div>
              <div className="loading-bar"></div>
              <div className="loading-bar"></div>
              <div className="loading-bar"></div>
              <div className="loading-bar"></div>
            </div>
          </div>
          <div className="loading-text">
            <h2 className="gradient-text">Tableau de Bord Étudiant</h2>
            <p className="loading-subtitle">Chargement de vos données académiques...</p>
          </div>
        </div>
      </div>
    );
  }

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Bonjour';
    if (hour < 18) return 'Bon après-midi';
    return 'Bonsoir';
  };

  return (
    <div className={`admin-dashboard mega-advanced ${theme} view-${viewMode}`} data-theme={theme}>
      {/* Sidebar Navigation */}
      <nav className={`sidebar mega-advanced ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-header">
          <div className="logo">
            <div className="logo-icon">🎓</div>
            {!sidebarCollapsed && (
              <div className="logo-text">
                <span className="logo-title">CampusBourses</span>
                <span className="logo-subtitle">Étudiant</span>
              </div>
            )}
          </div>
          <button 
            className="sidebar-toggle advanced"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Développer la sidebar' : 'Réduire la sidebar'}
          >
            <div className="toggle-icon">
              {sidebarCollapsed ? '›' : '‹'}
            </div>
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="sidebar-search">
            <SearchComponent
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              onSearchSubmit={handleSearchSubmit}
              searchResults={searchResults}
              onSearchResultClick={handleSearchResultClick}
            />
          </div>
        )}

        <div className="sidebar-nav">
          {[
            { id: 'overview', label: 'Tableau de Bord', icon: '📊' },
            { id: 'applications', label: 'Mes Demandes', icon: '📝', badge: dashboardData.stats?.total_applications },
            { id: 'documents', label: 'Documents', icon: '📁', badge: dashboardData.stats?.documents_uploaded }, 
            { id: 'notifications', label: 'Notifications', icon: '🔔', badge: unreadCount },
            { id: 'analytics', label: 'Analytiques', icon: '📈' }
          ].map(item => (
            <button
              key={item.id}
              className={`nav-item advanced ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => handleSidebarNavigation(item.id)}
            >
              <div className="nav-icon">{item.icon}</div>
              {!sidebarCollapsed && (
                <>
                  <span className="nav-label">{item.label}</span>
                  {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
                </>
              )}
              <div className="nav-indicator"></div>
            </button>
          ))}
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-actions">
            <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
            <ViewModeToggle mode={viewMode} onModeChange={setViewMode} />
          </div>
          
          <div className="user-info advanced">
            <div className="user-avatar">
              {user?.first_name?.charAt(0)?.toUpperCase() || user?.username?.charAt(0)?.toUpperCase() || 'É'}
              <div className="user-status online"></div>
            </div>
            {!sidebarCollapsed && (
              <div className="user-details">
                <span className="user-name">{user?.first_name || user?.username}</span>
                <span className="user-role">Étudiant</span>
                <span className="user-status-text">En ligne</span>
              </div>
            )}
          </div>
          
          <button 
            className="logout-btn advanced"
            onClick={onLogout}
            aria-label="Déconnexion"
          >
            <span className="logout-icon">🚪</span>
            {!sidebarCollapsed && <span>Déconnexion</span>}
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="main-content mega-advanced">
        {/* Header Premium */}
        <header className="dashboard-header-premium">
          <div className="header-content-premium">
            <div className="header-title-premium">
              <h1>
                {getGreeting()}, {user?.first_name || user?.username}
              </h1>
              <p className="header-subtitle-premium">
                Votre portail de bourses universitaires
                <span className="realtime-indicator-premium"> • En direct</span>
              </p>
            </div>
            <div className="header-actions-premium">
              <div className="header-controls-premium">
                <div className="time-period-display-premium">
                  <span>Période: {timeRange}</span>
                </div>
                {/* NOUVEAU : Bouton de rafraîchissement forcé */}
                <button className="btn-refresh-premium" onClick={handleForceRefresh}>
                  <span className="refresh-icon-premium">🔄</span>
                  Actualiser tout
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="dashboard-content advanced">
          {renderTabContent()}
        </div>
        
      </main>
      
      <button
        className="fab-chatbot"
        onClick={() => setIsChatbotOpen(true)}
        aria-label="Ouvrir le chatbot"
      >
        🤖
      </button>

      {isChatbotOpen && (
        <div className="popup-overlay">
          <div className="popup-container">
            <button className="popup-close" onClick={() => setIsChatbotOpen(false)}>×</button>
            <div className="popup-box">

              {/* Your Chatbot component */}
              <Chatbot onClose={() => setIsChatbotOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;