// src/components/Notifications.js - VERSION CORRIGÉE AVEC BOUTONS ALIGNÉS À DROITE
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import './Notifications.css';

const Notifications = ({ user }) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const navigate = useNavigate();

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await api.get('/users/student/notifications/');
      const allNotifications = response.data.recent || [];
      
      setNotifications(allNotifications);
      setUnreadCount(response.data.unread_count || 0);
      
    } catch (error) {
      console.error('Error loading notifications:', error);
      setError('Erreur lors du chargement des notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  const markAsRead = async (notificationId) => {
    try {
      await api.post(`/users/student/notifications/${notificationId}/read/`);
      
      setNotifications(prev => 
        prev.map(notif => 
          notif.id === notificationId 
            ? { ...notif, is_read: true }
            : notif
        )
      );
      setUnreadCount(prev => prev - 1);
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.post('/users/student/notifications/read-all/');
      
      setNotifications(prev => 
        prev.map(notif => ({ ...notif, is_read: true }))
      );
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  };

  const deleteNotification = async (notificationId) => {
    try {
      await api.delete(`/users/student/notifications/${notificationId}/delete/`);
      
      setNotifications(prev => 
        prev.filter(notif => notif.id !== notificationId)
      );
    } catch (error) {
      console.error('Error deleting notification:', error);
    }
  };

  const filteredNotifications = notifications.filter(notif => {
    if (filter === 'unread') return !notif.is_read;
    if (filter === 'important') return notif.is_important;
    return true;
  });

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

  const getNotificationIcon = (type) => {
    const icons = {
      'document_verified': '✅',
      'document_rejected': '❌',
      'application_approved': '🎓',
      'application_rejected': '📝',
      'application_under_review': '🔍',
      'system_alert': '🔔',
      'new_application': '📋',
      'application_submitted': '🚀'
    };
    return icons[type] || '🔔';
  };

  useEffect(() => {
    loadNotifications();
    
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  if (loading) {
    return (
      <div className="notifications-loading">
        <div className="loading-spinner"></div>
        <p>Chargement de vos notifications...</p>
      </div>
    );
  }

  return (
    <div className="notifications-page">
      {/* En-tête de page */}
      <header className="notifications-header">
        <div className="header-content">
          <h1>Mes Notifications</h1>
          <p>Restez informé de l'état de vos candidatures et documents</p>
        </div>
        
        <div className="header-actions">
          <div className="notifications-summary">
            <span className="unread-count">{unreadCount} non lues</span>
          </div>
          
          {unreadCount > 0 && (
            <button 
              className="btn-mark-all-read"
              onClick={markAllAsRead}
            >
              <span className="check-icon">✓</span>
              Tout marquer comme lu
            </button>
          )}
        </div>
      </header>

      {/* Filtres */}
      <div className="notifications-filters">
        <button 
          className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          Toutes
        </button>
        <button 
          className={`filter-btn ${filter === 'unread' ? 'active' : ''}`}
          onClick={() => setFilter('unread')}
        >
          Non lues
        </button>
        <button 
          className={`filter-btn ${filter === 'important' ? 'active' : ''}`}
          onClick={() => setFilter('important')}
        >
          Importantes
        </button>
      </div>

      {/* Séparateur */}
      <div className="divider"></div>

      {/* Liste des notifications */}
      <div className="notifications-list">
        {error && (
          <div className="error-message">
            <span>⚠️ {error}</span>
            <button onClick={loadNotifications}>Réessayer</button>
          </div>
        )}

        {filteredNotifications.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3>Aucune notification</h3>
            <p>
              {filter === 'all' 
                ? "Vous n'avez aucune notification dans l'historique" 
                : filter === 'unread' 
                  ? "Toutes vos notifications sont lues" 
                  : "Aucune notification importante"}
            </p>
          </div>
        ) : (
          filteredNotifications.map((notification) => (
            <div 
              key={notification.id} 
              className={`notification-item ${notification.is_read ? 'read' : 'unread'} ${notification.is_important ? 'important' : ''}`}
            >
              {/* Indicateur de statut */}
              {!notification.is_read && (
                <div className="unread-indicator"></div>
              )}

              <div className="notification-main-content">
                {/* Icône de notification */}
                <div className="notification-icon">
                  {getNotificationIcon(notification.notification_type)}
                  {notification.is_important && (
                    <div className="important-badge">!</div>
                  )}
                </div>

                {/* Contenu de la notification */}
                <div className="notification-content">
                  <div className="notification-header">
                    <h4 className="notification-title">{notification.title}</h4>
                    <div className="notification-meta">
                      <span className="notification-time">
                        {formatTimeAgo(notification.created_at)}
                      </span>
                    </div>
                  </div>
                  
                  <p className="notification-message">{notification.message}</p>

                  {/* Tags */}
                  <div className="notification-tags">
                    {notification.is_important && (
                      <span className="tag important-tag">Important</span>
                    )}
                    {notification.related_document && (
                      <span className="tag document">Document</span>
                    )}
                    {notification.related_application && (
                      <span className="tag application">Candidature</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions alignées à droite */}
              <div className="notification-actions-right">
                {!notification.is_read && (
                  <button 
                    className="btn-mark-read"
                    onClick={() => markAsRead(notification.id)}
                    title="Marquer comme lu"
                  >
                    <span className="check-icon">✓</span>
                  </button>
                )}
                
                <button 
                  className="btn-delete"
                  onClick={() => deleteNotification(notification.id)}
                  title="Supprimer"
                >
                  <span className="delete-icon">🗑️</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Actions globales */}
      <div className="notifications-actions">
        <button 
          className="btn-refresh"
          onClick={loadNotifications}
        >
          <span className="refresh-icon">🔄</span>
          Actualiser
        </button>
        
        {notifications.length > 0 && (
          <button 
            className="btn-clear-all"
            onClick={() => {
              if (window.confirm('Êtes-vous sûr de vouloir supprimer toutes les notifications ?')) {
                api.post('/users/student/notifications/delete-all/')
                  .then(() => {
                    setNotifications([]);
                    setUnreadCount(0);
                  })
                  .catch(error => {
                    console.error('Error deleting all notifications:', error);
                  });
              }
            }}
          >
            <span className="clear-icon">🗑️</span>
            Tout supprimer
          </button>
        )}
      </div>
    </div>
  );
};

export default Notifications;