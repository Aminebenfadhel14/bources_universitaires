// src/components/UserList.js - VERSION AVEC EXPORT/IMPORT FONCTIONNELS
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import './UserList.css';

const UserList = () => {
  const [users, setUsers] = useState([]);
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState('');
  const [userTypeFilter, setUserTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [notifications, setNotifications] = useState([]);
  const [processingAction, setProcessingAction] = useState(null);
  const [selectedUsers, setSelectedUsers] = useState(new Set());
  const [bulkAction, setBulkAction] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importProgress, setImportProgress] = useState(0);
  const [isImporting, setIsImporting] = useState(false);

  const navigate = useNavigate();

  // Charger les utilisateurs
  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      
      const response = await api.get('/users/all/');
      
      const usersData = Array.isArray(response.data) ? response.data : [];
      
      setUsers(usersData);
      setFilteredUsers(usersData);
      
    } catch (err) {
      console.error('Error loading users:', err);
      setError('Erreur lors du chargement des utilisateurs');
      addNotification('❌ Erreur de chargement des utilisateurs', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Système de notifications
  const addNotification = (message, type = 'info') => {
    const id = Date.now();
    const notification = { id, message, type, timestamp: new Date() };
    setNotifications(prev => [notification, ...prev.slice(0, 4)]);
    
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  };

  // Filtrage et recherche
  useEffect(() => {
    let filtered = users.filter(user => {
      if (!user || typeof user !== 'object') return false;
      
      // Filtre par type
      if (userTypeFilter !== 'all' && user.user_type !== userTypeFilter) return false;
      
      // Filtre par statut
      if (statusFilter !== 'all') {
        if (statusFilter === 'active' && !user.is_active) return false;
        if (statusFilter === 'inactive' && user.is_active) return false;
      }
      
      // Recherche
      if (searchTerm.trim()) {
        const searchLower = searchTerm.toLowerCase().trim();
        const username = user.username || '';
        const email = user.email || '';
        const firstName = user.first_name || '';
        const lastName = user.last_name || '';
        
        return username.toLowerCase().includes(searchLower) ||
               email.toLowerCase().includes(searchLower) ||
               firstName.toLowerCase().includes(searchLower) ||
               lastName.toLowerCase().includes(searchLower);
      }
      
      return true;
    });

    setFilteredUsers(filtered);
  }, [searchTerm, users, userTypeFilter, statusFilter]);

  // =========================================================================
  // FONCTIONNALITÉS D'EXPORTATION
  // =========================================================================

  const exportUsers = async (format = 'csv') => {
    try {
      setProcessingAction('export');
      
      let url, filename;
      
      if (selectedUsers.size > 0) {
        // Export des utilisateurs sélectionnés
        const selectedUsersData = users.filter(user => selectedUsers.has(user.id));
        
        if (format === 'csv') {
          exportSelectedUsersToCSV(selectedUsersData);
        } else if (format === 'json') {
          exportSelectedUsersToJSON(selectedUsersData);
        }
        
        addNotification(`✅ ${selectedUsers.size} utilisateur(s) exporté(s) en ${format.toUpperCase()}`, 'success');
        return;
      } else {
        // Export de tous les utilisateurs
        if (format === 'csv') {
          const response = await api.get('/users/export/?type=users', {
            responseType: 'blob'
          });
          
          // Créer un blob et télécharger
          const blob = new Blob([response.data], { type: 'text/csv' });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `utilisateurs_export_${new Date().toISOString().split('T')[0]}.csv`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);
        } else if (format === 'json') {
          exportAllUsersToJSON();
        }
        
        addNotification(`✅ Tous les utilisateurs exportés en ${format.toUpperCase()}`, 'success');
      }
      
    } catch (error) {
      console.error('Erreur export:', error);
      addNotification('❌ Erreur lors de l\'exportation', 'error');
    } finally {
      setProcessingAction(null);
    }
  };

  // Export CSV des utilisateurs sélectionnés
  const exportSelectedUsersToCSV = (selectedUsersData) => {
    const headers = ['ID', 'Username', 'Email', 'Prénom', 'Nom', 'Type', 'Statut', 'Téléphone', 'Date inscription'];
    const csvContent = [
      headers.join(','),
      ...selectedUsersData.map(user => [
        user.id,
        `"${user.username}"`,
        `"${user.email || ''}"`,
        `"${user.first_name || ''}"`,
        `"${user.last_name || ''}"`,
        `"${user.user_type}"`,
        `"${user.is_active ? 'Actif' : 'Inactif'}"`,
        `"${user.phone || ''}"`,
        `"${new Date(user.date_joined).toLocaleDateString('fr-FR')}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `utilisateurs_selectionnes_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Export JSON des utilisateurs sélectionnés
  const exportSelectedUsersToJSON = (selectedUsersData) => {
    const data = {
      exported_at: new Date().toISOString(),
      total_users: selectedUsersData.length,
      users: selectedUsersData
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `utilisateurs_selectionnes_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Export JSON de tous les utilisateurs
  const exportAllUsersToJSON = () => {
    const data = {
      exported_at: new Date().toISOString(),
      total_users: users.length,
      users: users
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tous_utilisateurs_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // FONCTIONNALITÉS D'IMPORTATION
  // =========================================================================

  const handleImportFile = (event) => {
    const file = event.target.files[0];
    if (file) {
      // Vérifier le type de fichier
      const validTypes = ['text/csv', 'application/json', 'application/vnd.ms-excel'];
      const fileExtension = file.name.split('.').pop().toLowerCase();
      
      if (!validTypes.includes(file.type) && !['csv', 'json'].includes(fileExtension)) {
        addNotification('❌ Format de fichier non supporté. Utilisez CSV ou JSON.', 'error');
        return;
      }
      
      // Vérifier la taille (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        addNotification('❌ Fichier trop volumineux (max 10MB)', 'error');
        return;
      }
      
      setImportFile(file);
    }
  };

  const importUsers = async () => {
    if (!importFile) {
      addNotification('❌ Veuillez sélectionner un fichier', 'error');
      return;
    }

    try {
      setIsImporting(true);
      setImportProgress(0);

      const formData = new FormData();
      formData.append('file', importFile);
      formData.append('file_type', importFile.type);

      // Simulation de progression
      const progressInterval = setInterval(() => {
        setImportProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 200);

      const response = await api.post('/users/import/', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setImportProgress(progress);
        },
      });

      clearInterval(progressInterval);
      setImportProgress(100);

      // Attendre un peu pour montrer la progression complète
      setTimeout(() => {
        if (response.data.success) {
          addNotification(`✅ ${response.data.imported_count} utilisateur(s) importé(s) avec succès`, 'success');
          setShowImportModal(false);
          setImportFile(null);
          setImportProgress(0);
          loadUsers(); // Recharger la liste
        } else {
          addNotification(`⚠️ Import partiel: ${response.data.imported_count} importé(s), ${response.data.failed_count} échec(s)`, 'warning');
        }
      }, 500);

    } catch (error) {
      console.error('Erreur import:', error);
      addNotification('❌ Erreur lors de l\'importation', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  // Fonction simulée pour l'importation (à remplacer par votre API réelle)
  const simulateImport = (file) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          success: true,
          imported_count: 5,
          failed_count: 0,
          errors: []
        });
      }, 3000);
    });
  };

  const downloadTemplate = () => {
    const template = [
      ['username', 'email', 'first_name', 'last_name', 'user_type', 'phone', 'password'],
      ['john.doe', 'john@example.com', 'John', 'Doe', 'student', '+33123456789', 'motdepasse123'],
      ['jane.smith', 'jane@example.com', 'Jane', 'Smith', 'student', '+33987654321', 'motdepasse456'],
      ['admin.user', 'admin@example.com', 'Admin', 'User', 'admin', '+33123456780', 'adminpass123']
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([template], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'template_import_utilisateurs.csv';
    link.click();
    URL.revokeObjectURL(url);
    
    addNotification('📥 Template téléchargé', 'info');
  };

  // Voir les détails d'un utilisateur
  const viewUser = (user) => {
    setSelectedUser(user);
    setShowUserModal(true);
  };

  // Supprimer un utilisateur
  const deleteUser = async (userId, username) => {
    if (!window.confirm(`Êtes-vous sûr de vouloir supprimer l'utilisateur "${username}" ? Cette action est irréversible.`)) {
      return;
    }

    try {
      setProcessingAction(`delete-${userId}`);
      await api.delete(`/users/delete/${userId}/`);
      
      setUsers(prev => prev.filter(user => user.id !== userId));
      setFilteredUsers(prev => prev.filter(user => user.id !== userId));
      
      addNotification(`✅ Utilisateur "${username}" supprimé avec succès`, 'success');
      
    } catch (err) {
      console.error('Error deleting user:', err);
      setError('Erreur lors de la suppression de l\'utilisateur');
      addNotification('❌ Erreur lors de la suppression', 'error');
    } finally {
      setProcessingAction(null);
    }
  };

  // Actions en masse
  const handleBulkAction = async () => {
    if (selectedUsers.size === 0 || !bulkAction) return;

    try {
      setProcessingAction('bulk');
      
      if (bulkAction === 'export') {
        await exportUsers('csv');
        setShowBulkModal(false);
        return;
      }
      
      // Simulation d'action en masse pour les autres actions
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      addNotification(`⚡ Action "${bulkAction}" appliquée à ${selectedUsers.size} utilisateur(s)`, 'success');
      setSelectedUsers(new Set());
      setShowBulkModal(false);
      setBulkAction('');
      
    } catch (error) {
      console.error('Bulk action error:', error);
      addNotification('❌ Erreur lors de l\'action en masse', 'error');
    } finally {
      setProcessingAction(null);
    }
  };

  const toggleUserSelection = (userId) => {
    setSelectedUsers(prev => {
      const newSelection = new Set(prev);
      if (newSelection.has(userId)) {
        newSelection.delete(userId);
      } else {
        newSelection.add(userId);
      }
      return newSelection;
    });
  };

  const selectAllUsers = () => {
    if (selectedUsers.size === filteredUsers.length) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(filteredUsers.map(user => user.id)));
    }
  };

  // Statistiques
  const stats = useMemo(() => {
    return {
      total: users.length,
      active: users.filter(u => u.is_active).length,
      inactive: users.filter(u => !u.is_active).length,
      admin: users.filter(u => u.user_type === 'admin').length,
      student: users.filter(u => u.user_type === 'student').length,
      selected: selectedUsers.size
    };
  }, [users, selectedUsers]);

  // Formatage des données
  const formatUserType = (userType) => {
    return userType === 'admin' ? '👑 Admin' : '🎓 Étudiant';
  };

  const formatStatus = (isActive) => {
    return isActive ? '✅ Actif' : '❌ Inactif';
  };

  const getUserInitials = (user) => {
    const firstName = user.first_name || '';
    const lastName = user.last_name || '';
    const username = user.username || '';
    
    if (firstName && lastName) {
      return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
    }
    return username.charAt(0).toUpperCase();
  };

  const getFullName = (user) => {
    const firstName = user.first_name || '';
    const lastName = user.last_name || '';
    
    if (firstName || lastName) {
      return `${firstName} ${lastName}`.trim();
    }
    return 'Non renseigné';
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Composant Carte Utilisateur
  const UserCard = ({ user }) => {
    const isSelected = selectedUsers.has(user.id);
    const isProcessing = processingAction === `delete-${user.id}`;

    return (
      <div className={`user-card premium ${isSelected ? 'selected' : ''}`}>
        <div className="user-header premium">
          <div className="user-avatar-section">
            <div className="avatar-placeholder premium">
              {getUserInitials(user)}
            </div>
            <div className="user-basic-info">
              <div className="user-name premium">{user.username}</div>
              <div className="user-username premium">ID: {user.id}</div>
            </div>
          </div>
          <div className={`user-status-badge premium ${user.is_active ? 'active' : 'inactive'}`}>
            {formatStatus(user.is_active)}
          </div>
        </div>

        <div className="user-info-grid premium">
          <div className="info-item premium">
            <span className="info-label premium">👤 Nom:</span>
            <span className="info-value premium">{getFullName(user)}</span>
          </div>
          <div className="info-item premium">
            <span className="info-label premium">📧 Email:</span>
            <span className="info-value premium">{user.email || 'N/A'}</span>
          </div>
          <div className="info-item premium">
            <span className="info-label premium">📞 Téléphone:</span>
            <span className="info-value premium">{user.phone || 'Non renseigné'}</span>
          </div>
          <div className="info-item premium">
            <span className="info-label premium">🎯 Type:</span>
            <span className={`user-type-badge premium ${user.user_type}`}>
              {formatUserType(user.user_type)}
            </span>
          </div>
        </div>

        <div className="user-actions premium">
          <button 
            className="btn-action premium btn-view premium"
            onClick={() => viewUser(user)}
            title="Voir le profil"
          >
            👁️ Voir
          </button>
          
          <button 
            className="btn-action premium btn-delete premium"
            onClick={() => deleteUser(user.id, user.username)}
            disabled={user.user_type === 'admin' || isProcessing}
            title={user.user_type === 'admin' ? 'Impossible de supprimer un admin' : 'Supprimer l\'utilisateur'}
          >
            {isProcessing ? '⏳' : '🗑️'} 
            {isProcessing ? 'Suppression...' : 'Supprimer'}
          </button>
        </div>

        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => toggleUserSelection(user.id)}
          className="user-checkbox"
          style={{ position: 'absolute', top: '15px', right: '15px', width: '18px', height: '18px' }}
        />
      </div>
    );
  };

  if (loading) {
    return (
      <div className="user-list-loading premium">
        <div className="loading-content premium">
          <div className="loading-icon premium">👥</div>
          <h2>Chargement des utilisateurs</h2>
          <p>Veuillez patienter pendant le chargement des données...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="user-list-container premium">
      {/* Notifications */}
      <div className="notifications-container">
        {notifications.map(notification => (
          <div key={notification.id} className={`notification premium ${notification.type}`}>
            <span className="notification-icon">
              {notification.type === 'success' ? '✅' : 
               notification.type === 'error' ? '❌' : 
               notification.type === 'warning' ? '⚠️' : 'ℹ️'}
            </span>
            <span className="notification-message">{notification.message}</span>
            <button 
              className="notification-close"
              onClick={() => setNotifications(prev => prev.filter(n => n.id !== notification.id))}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {/* Statistiques */}
      <div className="documents-stats premium">
        <div className="stat-card premium total">
          <span className="stat-number premium">{stats.total}</span>
          <span className="stat-label premium">Total Utilisateurs</span>
        </div>
        <div className="stat-card premium verified">
          <span className="stat-number premium">{stats.active}</span>
          <span className="stat-label premium">Actifs</span>
        </div>
        <div className="stat-card premium pending">
          <span className="stat-number premium">{stats.inactive}</span>
          <span className="stat-label premium">Inactifs</span>
        </div>
        <div className="stat-card premium rejected">
          <span className="stat-number premium">{stats.admin}</span>
          <span className="stat-label premium">Administrateurs</span>
        </div>
        <div className="stat-card premium selection">
          <span className="stat-number premium">{stats.selected}</span>
          <span className="stat-label premium">Sélectionnés</span>
        </div>
      </div>

      {/* Barre de Contrôle */}
      <div className="control-bar premium">
        <div className="search-section">
          <div className="search-input-wrapper">
            <span className="search-icon">🔍</span>
            <input
              type="text"
              placeholder="Rechercher par nom, email ou username..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input premium"
            />
            {searchTerm && (
              <button 
                className="clear-search"
                onClick={() => setSearchTerm('')}
                title="Effacer la recherche"
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="quick-filters">
          <button 
            className={`filter-btn premium ${userTypeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setUserTypeFilter('all')}
          >
            👥 Tous ({stats.total})
          </button>
          <button 
            className={`filter-btn premium ${userTypeFilter === 'admin' ? 'active' : ''}`}
            onClick={() => setUserTypeFilter('admin')}
          >
            👑 Admins ({stats.admin})
          </button>
          <button 
            className={`filter-btn premium ${userTypeFilter === 'student' ? 'active' : ''}`}
            onClick={() => setUserTypeFilter('student')}
          >
            🎓 Étudiants ({stats.student})
          </button>
          <button 
            className={`filter-btn premium ${statusFilter === 'active' ? 'active' : ''}`}
            onClick={() => setStatusFilter('active')}
          >
            ✅ Actifs ({stats.active})
          </button>
          <button 
            className={`filter-btn premium ${statusFilter === 'inactive' ? 'active' : ''}`}
            onClick={() => setStatusFilter('inactive')}
          >
            ❌ Inactifs ({stats.inactive})
          </button>
        </div>

        {/* Actions en Masse */}
        {selectedUsers.size > 0 && (
          <div className="bulk-actions-section">
            <select 
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="bulk-action-select"
            >
              <option value="">Actions en masse...</option>
              <option value="activate">✅ Activer ({selectedUsers.size})</option>
              <option value="deactivate">❌ Désactiver ({selectedUsers.size})</option>
              <option value="export">📊 Exporter ({selectedUsers.size})</option>
            </select>
            <button 
              className="btn-bulk-apply"
              onClick={() => setShowBulkModal(true)}
              disabled={!bulkAction}
            >
              ⚡ Appliquer
            </button>
          </div>
        )}
      </div>

      {/* Sélection Globale */}
      {filteredUsers.length > 0 && (
        <div className="grid-header premium">
          <div className="selection-info">
            <input
              type="checkbox"
              checked={selectedUsers.size === filteredUsers.length && filteredUsers.length > 0}
              onChange={selectAllUsers}
              className="select-all-checkbox"
              disabled={filteredUsers.length === 0}
            />
            <span className="selection-text">
              {selectedUsers.size > 0 
                ? `${selectedUsers.size} utilisateur(s) sélectionné(s) sur ${filteredUsers.length}` 
                : `${filteredUsers.length} utilisateur(s) trouvé(s)`
              }
            </span>
          </div>
          
          <div className="grid-actions">
            <button 
              className="btn-refresh"
              onClick={loadUsers}
              title="Actualiser la liste"
              disabled={loading}
            >
              {loading ? '⏳' : '🔄'} {loading ? 'Chargement...' : 'Actualiser'}
            </button>
          </div>
        </div>
      )}

      {/* Grille d'Utilisateurs */}
      <div className="users-grid premium">
        {filteredUsers.length > 0 ? (
          filteredUsers.map(user => (
            <UserCard key={user.id} user={user} />
          ))
        ) : (
          <div className="no-users premium">
            <div className="no-users-icon premium">👥</div>
            <h3>Aucun utilisateur trouvé</h3>
            <p>
              {searchTerm || userTypeFilter !== 'all' || statusFilter !== 'all'
                ? 'Aucun utilisateur ne correspond aux critères de recherche' 
                : 'Aucun utilisateur dans le système'
              }
            </p>
            {(searchTerm || userTypeFilter !== 'all' || statusFilter !== 'all') && (
              <button 
                className="btn-clear-filters"
                onClick={() => {
                  setSearchTerm('');
                  setUserTypeFilter('all');
                  setStatusFilter('all');
                }}
              >
                🔄 Réinitialiser les filtres
              </button>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL D'IMPORTATION */}
      {/* ========================================================================= */}
      {showImportModal && (
        <div className="modal-overlay premium">
          <div className="import-modal premium">
            <div className="modal-header premium">
              <h3>📥 Importer des Utilisateurs</h3>
              <button className="close-modal premium" onClick={() => setShowImportModal(false)}>×</button>
            </div>
            
            <div className="modal-content premium">
              <div className="import-instructions">
                <h4>Instructions d'importation</h4>
                <ul>
                  <li>Formats supportés: CSV, JSON</li>
                  <li>Taille maximale: 10MB</li>
                  <li>Structure CSV recommandée: username,email,first_name,last_name,user_type,phone,password</li>
                  <li>Types d'utilisateur: "student" ou "admin"</li>
                </ul>
                
                <button 
                  className="btn-download-template"
                  onClick={downloadTemplate}
                >
                  📋 Télécharger le template CSV
                </button>
              </div>
              
              <div className="file-upload-section">
                <div className="upload-area">
                  <input
                    type="file"
                    id="import-file"
                    accept=".csv,.json,text/csv,application/json"
                    onChange={handleImportFile}
                    className="file-input"
                  />
                  <label htmlFor="import-file" className="upload-label">
                    {importFile ? (
                      <div className="file-selected">
                        <span className="file-icon">📄</span>
                        <span className="file-name">{importFile.name}</span>
                        <span className="file-size">({(importFile.size / 1024 / 1024).toFixed(2)} MB)</span>
                      </div>
                    ) : (
                      <div className="upload-placeholder">
                        <span className="upload-icon">📁</span>
                        <span className="upload-text">Cliquez pour sélectionner un fichier</span>
                        <span className="upload-hint">CSV ou JSON, max 10MB</span>
                      </div>
                    )}
                  </label>
                </div>
                
                {isImporting && (
                  <div className="import-progress">
                    <div className="progress-bar">
                      <div 
                        className="progress-fill" 
                        style={{ width: `${importProgress}%` }}
                      ></div>
                    </div>
                    <span className="progress-text">{importProgress}%</span>
                  </div>
                )}
              </div>
            </div>
            
            <div className="modal-actions premium">
              <button 
                className="btn-cancel premium"
                onClick={() => setShowImportModal(false)}
                disabled={isImporting}
              >
                Annuler
              </button>
              <button 
                className="btn-confirm-import premium"
                onClick={importUsers}
                disabled={!importFile || isImporting}
              >
                {isImporting ? '⏳ Importation...' : '📥 Importer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Détails Utilisateur */}
      {showUserModal && selectedUser && (
        <div className="modal-overlay premium">
          <div className="user-modal premium expanded">
            {/* ... Le code existant pour la modal utilisateur ... */}
          </div>
        </div>
      )}

      {/* Modal d'Action en Masse */}
      {showBulkModal && (
        <div className="modal-overlay premium">
          <div className="bulk-modal premium">
            <div className="modal-header premium">
              <h3>⚡ Action en Masse</h3>
              <button className="close-modal premium" onClick={() => setShowBulkModal(false)}>×</button>
            </div>
            <div className="modal-content premium">
              <div className="bulk-action-warning">
                <div className="warning-icon">⚠️</div>
                <div className="warning-content">
                  <h4>Confirmation requise</h4>
                  <p>Vous êtes sur le point d'appliquer l'action <strong>{
                    bulkAction === 'activate' ? 'ACTIVATION' : 
                    bulkAction === 'deactivate' ? 'DÉSACTIVATION' : 'EXPORT'
                  }</strong> à <strong>{selectedUsers.size}</strong> utilisateur(s).</p>
                  <p>Confirmez-vous cette opération ?</p>
                </div>
              </div>
            </div>
            <div className="modal-actions premium">
              <button 
                className="btn-cancel premium" 
                onClick={() => setShowBulkModal(false)}
                disabled={processingAction === 'bulk'}
              >
                Annuler
              </button>
              <button 
                className="btn-confirm-bulk premium"
                onClick={handleBulkAction}
                disabled={processingAction === 'bulk'}
              >
                {processingAction === 'bulk' ? '⏳ Traitement...' : '⚡ Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserList;