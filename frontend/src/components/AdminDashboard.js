// src/components/AdminDashboard.js - VERSION COMPLÈTEMENT CORRIGÉE
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api';
import './AdminDashboard.css';
import Analytics from './Analytics';
import Reports from './Reports';
// Import de vos composants existants
import AdminDocuments from './AdminDocuments';
import UserList from './UserList';
import AdminApplications from './AdminApplications';

// Hook theme avancé avec détection système
const useTheme = () => {
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('admin-theme');
    if (savedTheme) return savedTheme;
    
    // Détection du theme système
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  const [systemTheme, setSystemTheme] = useState('light');

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    localStorage.setItem('admin-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    
    // Animation de transition
    document.documentElement.style.setProperty('--theme-transition', 'all 0.5s cubic-bezier(0.4, 0, 0.2, 1)');
  }, [theme]);

  const toggleTheme = useCallback((newTheme) => {
    setTheme(newTheme || (prev => prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggleTheme, systemTheme };
};

// Hook pour les données en temps réel
const useRealtimeData = (initialData) => {
  const [data, setData] = useState(initialData);
  const wsRef = useRef(null);

  useEffect(() => {
    // Simulation WebSocket pour les mises à jour en temps réel
    const interval = setInterval(() => {
      setData(prev => ({
        ...prev,
        systemHealth: {
          ...prev.systemHealth,
          cpu: Math.random() * 30 + 20,
          memory: Math.random() * 40 + 30,
          activeConnections: Math.floor(Math.random() * 50) + 10
        }
      }));
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  return [data, setData];
};

// Composant de graphique animé
const AnimatedChart = ({ data, type = 'bar', height = 120, color = 'primary' }) => {
  const [animated, setAnimated] = useState(false);
  const chartRef = useRef();

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setAnimated(true);
        }
      },
      { threshold: 0.1 }
    );

    if (chartRef.current) {
      observer.observe(chartRef.current);
    }

    return () => observer.disconnect();
  }, []);

  const maxValue = Math.max(...data);
  
  return (
    <div ref={chartRef} className={`animated-chart ${type} ${color}`} style={{ height }}>
      {data.map((value, index) => (
        <div
          key={index}
          className="chart-bar"
          style={{
            height: animated ? `${(value / maxValue) * 100}%` : '0%',
            animationDelay: `${index * 0.1}s`
          }}
        >
          <div className="chart-value">{value}</div>
        </div>
      ))}
    </div>
  );
};

// Composant de carte interactive avec hover avancé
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

// Ecran de chargement avancé
const AdvancedLoadingScreen = ({ theme }) => (
  <div className={`loading-screen mega-advanced ${theme}`} data-theme={theme}>
    <div className="loading-content">
      <div className="loading-animation">
        <div className="loading-logo">
          <div className="logo-shape animated">🎓</div>
          <div className="loading-orbits">
            <div className="orbit orbit-1"></div>
            <div className="orbit orbit-2"></div>
            <div className="orbit orbit-3"></div>
          </div>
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
        <h2 className="gradient-text">Initialisation du Tableau de Bord</h2>
        <p className="loading-subtitle">Chargement des analyses avancées et des données en temps réel...</p>
        <div className="loading-details">
          <span className="loading-step">✓ Authentification</span>
          <span className="loading-step current">→ Chargement des données</span>
          <span className="loading-step">→ Initialisation de l'interface</span>
        </div>
      </div>
    </div>
  </div>
);

// Fonction utilitaire pour les icônes de notification
const getNotificationIcon = (type) => {
  const icons = {
    'document_upload': '📄',
    'application_submitted': '📝',
    'user_registered': '👤',
    'document_verified': '✅',
    'document_rejected': '❌',
    'system_alert': '🚨',
    'security_alert': '🔒',
    'performance_issue': '⚡',
    'maintenance': '🔧',
    'application_approved': '✅',
    'application_rejected': '❌',
    'application_under_review': '🔍'
  };
  return icons[type] || '🔔';
};

const AdminDashboard = ({ user, onLogout }) => {
  const { theme, toggleTheme, systemTheme } = useTheme();
  const [dashboardData, setDashboardData] = useState({
    stats: null,
    notifications: [],
    recentActivity: [],
    documents: [],
    analytics: null,
    systemHealth: {},
    performance: {},
    userActivity: []
  });
  
  const [realtimeData, setRealtimeData] = useRealtimeData(dashboardData);
  const [loading, setLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [refreshInterval, setRefreshInterval] = useState(30);
  const [unreadCount, setUnreadCount] = useState(0);
  
  const navigate = useNavigate();
  const location = useLocation();

  // CORRECTION : Déterminer l'onglet actif depuis l'URL
  const getActiveTabFromPath = useCallback(() => {
    const path = location.pathname;
    console.log('Current path:', path);
    
    if (path.includes('/admin/users')) return 'users';
    if (path.includes('/admin/applications')) return 'applications';
    if (path.includes('/admin/documents')) return 'documents';
    if (path.includes('/admin/analytics')) return 'analytics';
    if (path.includes('/admin/reports')) return 'reports';
    if (path.includes('/admin/settings')) return 'settings';
    return 'overview';
  }, [location.pathname]);

  const [activeTab, setActiveTab] = useState(getActiveTabFromPath());

  // CORRECTION : Synchroniser l'onglet actif avec l'URL
  useEffect(() => {
    const currentTab = getActiveTabFromPath();
    console.log('Setting active tab to:', currentTab);
    setActiveTab(currentTab);
  }, [location.pathname, getActiveTabFromPath]);

  // CORRECTION : Navigation corrigée avec changement d'URL
  const handleNavigation = useCallback((tabId) => {
    console.log('Navigating to:', tabId);
    
    const routes = {
      'overview': '/admin/dashboard',
      'users': '/admin/users',
      'applications': '/admin/applications',
      'documents': '/admin/documents',
      'analytics': '/admin/analytics',
      'reports': '/admin/reports',
      'settings': '/admin/settings'
    };
    
    if (routes[tabId]) {
      navigate(routes[tabId]);
      setActiveTab(tabId);
    }
  }, [navigate]);

  // Données simulées avancées
  const simulatedData = useMemo(() => ({
    performance: {
      responseTime: [45, 52, 38, 61, 55, 48, 42],
      uptime: 99.98,
      errorRate: 0.23,
      throughput: 1250
    },
    userActivity: [
      { time: '09:00', users: 45, actions: 120 },
      { time: '10:00', users: 78, actions: 210 },
      { time: '11:00', users: 92, actions: 185 },
      { time: '12:00', users: 65, actions: 95 },
      { time: '13:00', users: 88, actions: 165 },
      { time: '14:00', users: 101, actions: 230 },
      { time: '15:00', users: 95, actions: 195 }
    ]
  }), []);

  const getFallbackStats = useCallback(() => ({
    total_users: 0,
    total_students: 0,
    total_documents: 0,
    unverified_documents: 0,
    pending_applications: 0,
    pending_notifications: 0,
    today_documents: 0,
    week_documents: 0,
    monthly_growth: 0,
    active_sessions: 0
  }), []);

  // Chargement des données avancé
  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      
      const [
        statsResponse, 
        notificationsResponse, 
        documentsResponse,
        analyticsResponse,
        applicationsResponse
      ] = await Promise.allSettled([
        api.get('/users/admin/stats/'),
        api.get('/users/admin/notifications/'),
        api.get('/users/admin/documents/'),
        api.get('/users/admin/analytics/'),
        api.get('/users/admin/applications/')
      ]);

      const applications = applicationsResponse.status === 'fulfilled' ? applicationsResponse.value.data : [];
      const pendingApplications = applications.filter(app => 
        app.status === 'submitted' || app.status === 'under_review'
      ).length;

      const newData = {
        stats: statsResponse.status === 'fulfilled' ? {
          ...statsResponse.value.data,
          pending_applications: pendingApplications
        } : getFallbackStats(),
        notifications: notificationsResponse.status === 'fulfilled' ? notificationsResponse.value.data.unread || [] : [],
        recentActivity: notificationsResponse.status === 'fulfilled' ? notificationsResponse.value.data.recent || [] : [],
        documents: documentsResponse.status === 'fulfilled' ? documentsResponse.value.data : [],
        applications: applications,
        analytics: analyticsResponse.status === 'fulfilled' ? analyticsResponse.value.data : null,
        performance: simulatedData.performance,
        userActivity: simulatedData.userActivity,
        systemHealth: {
          cpu: Math.random() * 30 + 20,
          memory: Math.random() * 40 + 30,
          storage: Math.random() * 50 + 40,
          responseTime: Math.random() * 100 + 50,
          uptime: 99.98,
          activeConnections: Math.floor(Math.random() * 50) + 10,
          status: 'optimal'
        }
      };

      setDashboardData(newData);
      setRealtimeData(newData);
      
      setUnreadCount(notificationsResponse.status === 'fulfilled' ? 
        notificationsResponse.value.data.unread_count || 0 : 0);

    } catch (error) {
      console.error('Error loading dashboard data:', error);
      const fallbackData = {
        ...dashboardData,
        stats: getFallbackStats(),
        performance: simulatedData.performance,
        userActivity: simulatedData.userActivity
      };
      setDashboardData(fallbackData);
      setRealtimeData(fallbackData);
    } finally {
      setLoading(false);
    }
  }, [simulatedData, getFallbackStats]);

  // Gestion des notifications avancée
  const markNotificationAsRead = useCallback(async (notificationId) => {
    try {
      await api.post(`/users/admin/notifications/${notificationId}/read/`);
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
      await Promise.all(
        dashboardData.notifications.map(notification =>
          api.post(`/users/admin/notifications/${notification.id}/read/`)
        )
      );
      setDashboardData(prev => ({ ...prev, notifications: [] }));
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  }, [dashboardData.notifications]);

  // Effects avancés
  useEffect(() => {
    if (activeTab === 'overview') {
      loadDashboardData();
      
      const interval = setInterval(loadDashboardData, refreshInterval * 1000);
      return () => clearInterval(interval);
    }
  }, [loadDashboardData, refreshInterval, activeTab]);

  // Composants memoïsés avancés avec style premium
  const PremiumMetricCard = useMemo(() => {
    const MetricCardComponent = ({ 
      title, 
      value, 
      trend, 
      icon, 
      type, 
      comparison, 
      onClick,
      format = 'number',
      chartData,
      secondaryValue,
      status = 'normal'
    }) => {
      const formatValue = (val) => {
        if (format === 'percentage') return `${val}%`;
        if (format === 'currency') return `€${val?.toLocaleString() || '0'}`;
        if (format === 'duration') return `${val}ms`;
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
          
          {chartData && (
            <div className="metric-chart-premium">
              <AnimatedChart data={chartData} height={40} color={type} />
            </div>
          )}
          
          <div className="metric-footer-premium">
            <div className="progress-indicator-premium">
              <div 
                className="progress-bar-premium"
                style={{ width: `${Math.min((value / 1000) * 100, 100)}%` }}
              ></div>
            </div>
          </div>
        </InteractiveCard>
      );
    };
    return React.memo(MetricCardComponent);
  }, []);

  const PremiumActionCard = useMemo(() => {
    const ActionCardComponent = ({ 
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
    );
    return React.memo(ActionCardComponent);
  }, []);

  const PremiumNotificationItem = useMemo(() => {
    const NotificationComponent = ({ notification, index }) => (
      <InteractiveCard className={`notification-item-premium ${notification.is_read ? 'read' : 'unread'} priority-${notification.priority || 'medium'}`} elevation={1}>
        <div className="notification-indicator-premium"></div>
        <div className="notification-icon-premium">
          {getNotificationIcon(notification.notification_type)}
          {notification.priority === 'high' && <div className="priority-badge-premium">!</div>}
        </div>
        <div className="notification-content-premium">
          <div className="notification-header-premium">
            <h5>{notification.title}</h5>
            <div className="notification-meta-premium">
              <span className="notification-time-premium">{notification.time_ago}</span>
              {notification.category && (
                <span className="notification-category-premium">{notification.category}</span>
              )}
            </div>
          </div>
          <p>{notification.message}</p>
          <div className="notification-tags-premium">
            {notification.student_name && (
              <span className="tag-premium student">{notification.student_name}</span>
            )}
            {notification.document_type_display && (
              <span className="tag-premium document">{notification.document_type_display}</span>
            )}
            {notification.urgency && (
              <span className={`tag-premium urgency ${notification.urgency}`}>{notification.urgency}</span>
            )}
          </div>
        </div>
        <div className="notification-actions-premium">
          {!notification.is_read && (
            <button 
              className="btn-mark-read-premium"
              onClick={(e) => {
                e.stopPropagation();
                markNotificationAsRead(notification.id);
              }}
              aria-label="Mark as read"
            >
              <span>✓</span>
            </button>
          )}
          <button className="btn-notification-action-premium" onClick={(e) => {
            e.stopPropagation();
            // Action supplémentaire
          }}>
            ⋮
          </button>
        </div>
      </InteractiveCard>
    );
    return React.memo(NotificationComponent);
  }, [markNotificationAsRead]);

  // Composants de UI avancés
  const ThemeToggle = useMemo(() => {
    const ToggleComponent = () => (
      <div className="theme-toggle-container">
        <button 
          className="theme-toggle advanced"
          onClick={() => toggleTheme()}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <div className="theme-toggle-track">
            <div className="theme-toggle-thumb">
              {theme === 'dark' ? '🌙' : '☀️'}
            </div>
          </div>
          <span className="theme-label">
            {theme === 'dark' ? 'Sombre' : 'Clair'}
          </span>
        </button>
        
        <div className="theme-options">
          <button 
            className={`theme-option ${theme === 'light' ? 'active' : ''}`}
            onClick={() => toggleTheme('light')}
          >
            Clair
          </button>
          <button 
            className={`theme-option ${theme === 'dark' ? 'active' : ''}`}
            onClick={() => toggleTheme('dark')}
          >
            Sombre
          </button>
          <button 
            className={`theme-option ${theme === 'auto' ? 'active' : ''}`}
            onClick={() => toggleTheme('auto')}
          >
            Auto
          </button>
        </div>
      </div>
    );
    return React.memo(ToggleComponent);
  }, [theme, toggleTheme]);

  const ViewModeToggle = useMemo(() => {
    const ToggleComponent = ({ mode, onChange }) => (
      <div className="view-mode-toggle">
        <button 
          className={`view-mode-btn ${mode === 'grid' ? 'active' : ''}`}
          onClick={() => onChange('grid')}
          aria-label="Grid view"
        >
          ⏹️
        </button>
        <button 
          className={`view-mode-btn ${mode === 'list' ? 'active' : ''}`}
          onClick={() => onChange('list')}
          aria-label="List view"
        >
          ☰
        </button>
        <button 
          className={`view-mode-btn ${mode === 'compact' ? 'active' : ''}`}
          onClick={() => onChange('compact')}
          aria-label="Compact view"
        >
          ⬜
        </button>
      </div>
    );
    return React.memo(ToggleComponent);
  }, []);

  // Calculs avancés
  const calculateTrends = useMemo(() => {
    const { stats } = dashboardData;
    if (!stats) return {};
    
    return {
      total_users: { value: '+12.5%', direction: 'positive' },
      total_students: { value: '+8.3%', direction: 'positive' },
      total_documents: { value: '+23.1%', direction: 'positive' },
      unverified_documents: { value: '+5.2%', direction: 'negative' },
      pending_applications: { value: '+15.7%', direction: 'negative' },
      today_documents: { value: '+15.7%', direction: 'positive' },
      active_sessions: { value: '+18.2%', direction: 'positive' },
      notifications: { value: unreadCount > 0 ? '+3.8%' : '0%', direction: unreadCount > 0 ? 'negative' : 'neutral' }
    };
  }, [dashboardData.stats, unreadCount]);

  // Données enrichies pour les composants
  const premiumMetricCardsData = useMemo(() => [
    {
      key: 'users',
      title: 'UTILISATEURS TOTAUX',
      value: dashboardData.stats?.total_users || 0,
      trend: calculateTrends.total_users,
      icon: '👥',
      type: 'users',
      comparison: 'vs mois dernier',
      chartData: [45, 52, 38, 61, 55, 48, 42],
      status: 'normal',
      onClick: () => handleNavigation('users')
    },
    {
      key: 'students',
      title: 'ÉTUDIANTS ACTIFS',
      value: dashboardData.stats?.total_students || 0,
      trend: calculateTrends.total_students,
      icon: '🎓',
      type: 'students',
      comparison: 'actuellement inscrits',
      secondaryValue: dashboardData.stats?.active_sessions || 0,
      status: 'positive',
      onClick: () => handleNavigation('users')
    },
    {
      key: 'documents',
      title: 'DOCUMENTS TOTAUX',
      value: dashboardData.stats?.total_documents || 0,
      trend: calculateTrends.total_documents,
      icon: '📁',
      type: 'documents',
      comparison: 'tous les temps',
      chartData: [120, 145, 132, 168, 155, 142, 165],
      status: 'normal',
      onClick: () => handleNavigation('documents')
    },
    {
      key: 'pending',
      title: 'EN ATTENTE DE REVUE',
      value: dashboardData.stats?.unverified_documents || 0,
      trend: calculateTrends.unverified_documents,
      icon: '⏳',
      type: 'pending',
      comparison: 'nécessite attention',
      status: 'warning',
      onClick: () => handleNavigation('documents')
    },
    {
      key: 'applications',
      title: 'DEMANDES EN ATTENTE',
      value: dashboardData.stats?.pending_applications || 0,
      trend: calculateTrends.pending_applications,
      icon: '📝',
      type: 'applications',
      comparison: 'nécessite examen',
      status: 'warning',
      onClick: () => handleNavigation('applications')
    },
    {
      key: 'performance',
      title: 'TEMPS DE RÉPONSE',
      value: dashboardData.performance?.responseTime?.[6] || 45,
      trend: { value: '-12%', direction: 'positive' },
      icon: '⚡',
      type: 'performance',
      comparison: 'moyenne 45ms',
      format: 'duration',
      chartData: dashboardData.performance?.responseTime || [],
      status: 'positive',
      onClick: () => handleNavigation('analytics')
    },
    {
      key: 'alerts',
      title: 'ALERTES ACTIVES',
      value: unreadCount,
      trend: calculateTrends.notifications,
      icon: '🔔',
      type: 'alerts',
      comparison: 'nécessite revue',
      status: unreadCount > 5 ? 'warning' : 'normal',
      onClick: () => handleNavigation('analytics')
    }
  ], [dashboardData, calculateTrends, unreadCount, handleNavigation]);

  const premiumActionsData = useMemo(() => [
    {
      key: 'users',
      title: 'Gestion des Utilisateurs',
      description: 'Gérez les comptes, permissions et contrôle d\'accès',
      icon: '👥',
      variant: 'primary',
      count: dashboardData.stats?.total_users,
      progress: 75,
      estimatedTime: '2-3 min',
      priority: 'high',
      onClick: () => handleNavigation('users')
    },
    {
      key: 'documents',
      title: 'Revue des Documents',
      description: 'Vérifiez et validez les soumissions étudiantes',
      icon: '📁',
      variant: 'warning',
      count: dashboardData.stats?.unverified_documents,
      progress: dashboardData.stats?.unverified_documents > 0 ? 
        Math.min((dashboardData.stats.unverified_documents / 50) * 100, 100) : 0,
      estimatedTime: '5-10 min',
      priority: dashboardData.stats?.unverified_documents > 10 ? 'high' : 'medium',
      onClick: () => handleNavigation('documents'),
      disabled: !dashboardData.stats?.unverified_documents
    },
    {
      key: 'applications',
      title: 'Gestion des Demandes',
      description: 'Examinez et traitez les demandes de bourse',
      icon: '📝',
      variant: 'info',
      count: dashboardData.stats?.pending_applications,
      progress: dashboardData.stats?.pending_applications > 0 ? 
        Math.min((dashboardData.stats.pending_applications / 20) * 100, 100) : 0,
      estimatedTime: '10-15 min',
      priority: dashboardData.stats?.pending_applications > 5 ? 'high' : 'medium',
      onClick: () => handleNavigation('applications'),
      disabled: !dashboardData.stats?.pending_applications
    },
    {
      key: 'analytics',
      title: 'Analyses Avancées',
      description: 'Insights profonds et rapports de performance',
      icon: '📊',
      variant: 'info',
      progress: 100,
      estimatedTime: '1-2 min',
      priority: 'medium',
      onClick: () => handleNavigation('analytics')
    },
    {
      key: 'system',
      title: 'Paramètres Système',
      description: 'Configurez les paramètres et préférences de la plateforme',
      icon: '⚙️',
      variant: 'secondary',
      progress: 40,
      estimatedTime: '3-5 min',
      priority: 'low',
      onClick: () => handleNavigation('settings')
    }
  ], [dashboardData.stats, handleNavigation]);

  // Fonctions helper pour éviter les erreurs de spread avec key
  const getMetricProps = useCallback((metric) => {
    const { key, ...props } = metric;
    return props;
  }, []);

  const getActionProps = useCallback((action) => {
    const { key, ...props } = action;
    return props;
  }, []);

  // CORRECTION : Fonction pour rendre le contenu de l'onglet actif
  const renderTabContent = () => {
    if (loading && activeTab === 'overview') {
      return <AdvancedLoadingScreen theme={theme} />;
    }

    switch (activeTab) {
      case 'users':
        return (
          <div className="tab-content-wrapper">
            <UserList hideHeader={true} />
          </div>
        );
      case 'documents':
        return (
          <div className="tab-content-wrapper">
            <AdminDocuments hideHeader={true} />
          </div>
        );
      case 'applications':
        return (
          <div className="tab-content-wrapper">
            <AdminApplications hideHeader={true} />
          </div>
        );
      case 'analytics':
        return (
          <div className="tab-content-wrapper">
            <Analytics hideHeader={true} />
          </div>
        );
      case 'reports':
        return (
          <div className="tab-content-wrapper">
            <Reports hideHeader={true} />
          </div>
        );
      case 'overview':
      default:
        return (
          <div className={`overview-grid-premium view-${viewMode}`}>
            {/* Key Metrics Section Premium */}
            <section className="metrics-section advanced">
              <div className="section-header-premium">
                <h2>Indicateurs Clés de Performance</h2>
                <div className="section-actions-premium">
                  <span className="last-updated-premium">
                    Mis à jour: {new Date().toLocaleTimeString()}
                  </span>
                  <div className="section-view-controls">
                    <span className="data-freshness-premium">
                      <span className="freshness-dot-premium live"></span>
                      <span>Temps réel</span>
                    </span>
                  </div>
                </div>
              </div>
              <div className={`metrics-grid-premium view-${viewMode}`}>
                {premiumMetricCardsData.map(metric => (
                  <PremiumMetricCard 
                    key={metric.key}
                    title={metric.title}
                    value={metric.value}
                    trend={metric.trend}
                    icon={metric.icon}
                    type={metric.type}
                    comparison={metric.comparison}
                    chartData={metric.chartData}
                    status={metric.status}
                    onClick={metric.onClick}
                    format={metric.format}
                    secondaryValue={metric.secondaryValue}
                  />
                ))}
              </div>
            </section>

            {/* Quick Actions & System Health Grid Premium */}
            <div className="actions-health-grid-premium">
              <section className="actions-section advanced">
                <div className="section-header-premium">
                  <h3>Actions Rapides</h3>
                  <span className="section-subtitle">Tâches fréquemment utilisées</span>
                </div>
                <div className={`actions-grid-premium view-${viewMode}`}>
                  {premiumActionsData.map(action => (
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

              {/* System Health Premium */}
              <section className="health-section-premium">
                <div className="section-header-premium">
                  <h3>Santé du Système</h3>
                  <span className={`health-status-premium ${realtimeData.systemHealth.status}`}>
                    {realtimeData.systemHealth.status?.toUpperCase()}
                  </span>
                </div>
                <div className="health-cards-premium">
                  <InteractiveCard className="health-card-premium" elevation={2}>
                    <div className="health-header-premium">
                      <div className="health-icon-premium">💻</div>
                      <div className="health-info-premium">
                        <span className="health-title-premium">Statut du Serveur</span>
                        <span className={`health-status-premium ${realtimeData.systemHealth.status}`}>
                          {realtimeData.systemHealth.status?.toUpperCase()}
                        </span>
                      </div>
                    </div>
                    <div className="health-metrics-premium">
                      <div className="health-metric-premium">
                        <span>Utilisation CPU</span>
                        <div className="metric-with-chart-premium">
                          <span>{realtimeData.systemHealth.cpu?.toFixed(1)}%</span>
                          <div className="mini-chart-premium">
                            <AnimatedChart 
                              data={[realtimeData.systemHealth.cpu || 0]} 
                              type="bar" 
                              height={20}
                              color="performance"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="health-metric-premium">
                        <span>Mémoire</span>
                        <div className="metric-with-chart-premium">
                          <span>{realtimeData.systemHealth.memory?.toFixed(1)}%</span>
                          <div className="mini-chart-premium">
                            <AnimatedChart 
                              data={[realtimeData.systemHealth.memory || 0]} 
                              type="bar" 
                              height={20}
                              color="memory"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="health-metric-premium">
                        <span>Connexions Actives</span>
                        <span className="connection-count-premium">
                          {realtimeData.systemHealth.activeConnections}
                        </span>
                      </div>
                      <div className="health-metric-premium">
                        <span>Disponibilité</span>
                        <span>{realtimeData.systemHealth.uptime}%</span>
                      </div>
                    </div>
                  </InteractiveCard>
                </div>
              </section>
            </div>

            {/* Recent Activity Premium */}
            <section className="activity-section-premium">
              <div className="section-header-premium">
                <div className="section-title-group-premium">
                  <h3>Activité Récente</h3>
                  <span className="activity-count-premium">{unreadCount} notifications non lues</span>
                </div>
                <div className="section-actions-premium">
                  {unreadCount > 0 && (
                    <button 
                      className="btn-mark-all-premium"
                      onClick={markAllNotificationsAsRead}
                    >
                      <span>✓</span>
                      Tout marquer comme lu
                    </button>
                  )}
                  <button className="btn-filter-activity-premium">
                    <span>🔧</span>
                    Filtrer
                  </button>
                </div>
              </div>
              <div className={`activity-list-premium view-${viewMode}`}>
                {dashboardData.notifications.length > 0 ? (
                  dashboardData.notifications.map((notification, index) => (
                    <PremiumNotificationItem 
                      key={notification.id} 
                      notification={notification}
                      index={index}
                    />
                  ))
                ) : (
                  <InteractiveCard className="empty-state-premium" elevation={1}>
                    <div className="empty-icon-premium">🎉</div>
                    <h4>Tout est à jour !</h4>
                    <p>Aucune nouvelle notification pour le moment.</p>
                    <button className="btn-check-again-premium" onClick={loadDashboardData}>
                      Vérifier à nouveau
                    </button>
                  </InteractiveCard>
                )}
              </div>
            </section>

            {/* User Activity Chart Premium */}
            <section className="analytics-preview-section">
              <div className="section-header-premium">
                <h3>Aperçu de l'Activité Utilisateur</h3>
                <span className="section-subtitle">Engagement des utilisateurs en temps réel</span>
              </div>
              <InteractiveCard className="analytics-preview-premium" elevation={2}>
                <div className="analytics-header-premium">
                  <div className="analytics-stats-premium">
                    <div className="analytics-stat-premium">
                      <span className="stat-value-premium">1,247</span>
                      <span className="stat-label-premium">Total Aujourd'hui</span>
                    </div>
                    <div className="analytics-stat-premium">
                      <span className="stat-value-premium">+18%</span>
                      <span className="stat-label-premium">vs Hier</span>
                    </div>
                  </div>
                </div>
                <AnimatedChart 
                  data={dashboardData.userActivity?.map(a => a.users) || [45, 78, 92, 65, 88, 101, 95]}
                  height={200}
                  color="users"
                />
                <div className="analytics-footer-premium">
                  <div className="time-labels-premium">
                    {dashboardData.userActivity?.map(activity => (
                      <span key={activity.time} className="time-label-premium">{activity.time}</span>
                    ))}
                  </div>
                </div>
              </InteractiveCard>
            </section>
          </div>
        );
    }
  };

  return (
    <div className={`admin-dashboard mega-advanced ${theme} view-${viewMode}`} data-theme={theme}>
      {/* Sidebar Navigation Avancée */}
      <nav className={`sidebar mega-advanced ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-header">
          <div className="logo">
            <div className="logo-icon">🎓</div>
            {!sidebarCollapsed && (
              <div className="logo-text">
                <span className="logo-title">CampusBourses</span>
                <span className="logo-subtitle">Admin Pro</span>
              </div>
            )}
          </div>
          <button 
            className="sidebar-toggle advanced"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <div className="toggle-icon">
              {sidebarCollapsed ? '›' : '‹'}
            </div>
          </button>
        </div>

        {/* Recherche globale */}
        {!sidebarCollapsed && (
          <div className="sidebar-search">
            <div className="search-container">
              <input
                type="text"
                placeholder="Rechercher..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-input"
              />
              <span className="search-icon">🔍</span>
            </div>
          </div>
        )}

        {/* Navigation améliorée */}
        <div className="sidebar-nav">
          {[
            { id: 'overview', label: 'Tableau de Bord', icon: '📊', badge: unreadCount },
            { id: 'users', label: 'Utilisateurs', icon: '👥', badge: dashboardData.stats?.total_users },
            { id: 'applications', label: 'Demandes', icon: '📝', badge: dashboardData.stats?.pending_applications },
            { id: 'documents', label: 'Documents', icon: '📁', badge: dashboardData.stats?.unverified_documents },
            { id: 'analytics', label: 'Analyses', icon: '📈' },
            { id: 'reports', label: 'Rapports', icon: '📋' },
            { id: 'settings', label: 'Paramètres', icon: '⚙️' }
          ].map(item => (
            <button
              key={item.id}
              className={`nav-item advanced ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => handleNavigation(item.id)}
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
            <ThemeToggle />
            <ViewModeToggle mode={viewMode} onChange={setViewMode} />
          </div>
          
          <div className="user-info advanced">
            <div className="user-avatar">
              {user?.username?.charAt(0).toUpperCase() || 'A'}
              <div className="user-status online"></div>
            </div>
            {!sidebarCollapsed && (
              <div className="user-details">
                <span className="user-name">{user?.username}</span>
                <span className="user-role">Administrateur</span>
                <span className="user-status-text">En ligne</span>
              </div>
            )}
          </div>
          
          <button 
            className="logout-btn advanced"
            onClick={onLogout}
            aria-label="Logout"
          >
            <span className="logout-icon">🚪</span>
            {!sidebarCollapsed && <span>Déconnexion</span>}
          </button>
        </div>
      </nav>

      {/* Main Content Area Premium */}
      <main className="main-content mega-advanced">

        {/* Header Premium Style Admin Documents */}
        <header className="dashboard-header-premium">
          <div className="header-content-premium">
            <div className="header-title-premium">
              <h1>
                {activeTab === 'overview' && 'Tableau de Bord Administration'}
                {activeTab === 'users' && 'Gestion des Utilisateurs'}
                {activeTab === 'applications' && 'Gestion des Demandes'}
                {activeTab === 'documents' && 'Gestion des Documents'}
                {activeTab === 'analytics' && 'Analyses Avancées'}
                {activeTab === 'reports' && 'Rapports'}
                {activeTab === 'settings' && 'Paramètres Système'}
              </h1>
              <p className="header-subtitle-premium">
                {activeTab === 'overview' && (
                  <>Bon retour, <strong>{user?.username}</strong>. Tous les systèmes fonctionnent parfaitement.</>
                )}
                {activeTab === 'users' && 'Gérez les comptes utilisateurs et leurs permissions'}
                {activeTab === 'applications' && 'Examinez et traitez les demandes de bourse des étudiants'}
                {activeTab === 'documents' && 'Vérifiez et validez les documents des étudiants'}
                {activeTab === 'analytics' && 'Analyses détaillées et statistiques de performance'}
                {activeTab === 'reports' && 'Générez et consultez les rapports du système'}
                {activeTab === 'settings' && 'Configurez les paramètres de la plateforme'}
              </p>
            </div>
            <div className="header-actions-premium">
              <div className="header-controls-premium">
                {activeTab === 'overview' && (
                  <>
                    <div className="time-period-display-premium">
                      <span>30 derniers jours</span>
                    </div>
                    
                    <div className="refresh-controls-premium">
                      <span>30s</span>
                      <button className="btn-refresh-premium" onClick={loadDashboardData}>
                        <span className="refresh-icon-premium">🔄</span>
                        Actualiser
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Content Premium */}
        <div className="dashboard-content advanced">
          {renderTabContent()}
        </div>
      </main>

      {/* Floating Action Button */}
      <button className="fab" onClick={loadDashboardData} aria-label="Quick actions">
        <span className="fab-icon">⚡</span>
      </button>

      {/* Progress Bar Globale */}
      <div className="global-progress">
        <div className="progress-bar global" style={{ width: '75%' }}></div>
      </div>
    </div>
  );
};

export default AdminDashboard;