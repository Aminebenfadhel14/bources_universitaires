// src/components/AdminDocuments.js - VERSION CORRIGÉE SANS DOUBLON DE TITRE
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api';
import './AdminDocuments.css';

const AdminDocuments = ({ hideHeader = false }) => { // AJOUT: prop hideHeader
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [viewing, setViewing] = useState({});
  const [downloading, setDownloading] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [selectedDocuments, setSelectedDocuments] = useState(new Set());
  const [bulkAction, setBulkAction] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [stats, setStats] = useState({
    total: 0,
    verified: 0,
    pending: 0,
    rejected: 0
  });
  const [refreshInterval, setRefreshInterval] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [documentTypes, setDocumentTypes] = useState([]);
  const [selectedType, setSelectedType] = useState('all');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [realTimeUpdates, setRealTimeUpdates] = useState(false);
  const [documentPreview, setDocumentPreview] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [processingAction, setProcessingAction] = useState(null);
  const [actionProgress, setActionProgress] = useState(0);
  const [quickRejectReasons, setQuickRejectReasons] = useState([
    "Document illisible",
    "Document expiré",
    "Informations manquantes",
    "Format non supporté",
    "Document falsifié",
    "Mauvais type de document"
  ]);
  const [showQuickReasons, setShowQuickReasons] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  // FONCTIONS D'UTILITAIRE AMÉLIORÉES - DÉPLACÉES AVANT filteredDocuments
  const getDocumentIcon = (documentType) => {
    const icons = {
      'identity': '🆔',
      'academic': '📚',
      'financial': '💰',
      'residence': '🏠',
      'other': '📄'
    };
    return icons[documentType] || '📄';
  };

  const getDocumentTypeLabel = (documentType) => {
    const labels = {
      'identity': "Pièce d'identité",
      'academic': "Relevé de notes",
      'financial': "Relevé bancaire",
      'residence': "Justificatif de domicile",
      'other': "Autre document"
    };
    return labels[documentType] || "Document";
  };

  const getDisplayType = (document) => {
    return document.document_type_display || 
           getDocumentTypeLabel(document.document_type) || 
           "Document";
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getTimeAgo = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'À l\'instant';
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    if (diffHours < 24) return `Il y a ${diffHours} h`;
    if (diffDays === 1) return 'Hier';
    if (diffDays < 7) return `Il y a ${diffDays} j`;
    return date.toLocaleDateString('fr-FR');
  };

  // CORRECTION CRITIQUE : Gestion robuste de la navigation
  useEffect(() => {
    console.log('AdminDocuments mounted - Navigation ready');
    
    // S'assurer que la navigation est disponible
    if (typeof navigate !== 'function') {
      console.error('Navigation non disponible');
      return;
    }

    // Fonction de navigation globale
    window.handleAdminNavigation = (path) => {
      console.log('Navigating to:', path);
      navigate(path);
    };

    return () => {
      // Nettoyage
      window.handleAdminNavigation = null;
    };
  }, [navigate]);

  // Navigation handler optimisé
  const handleNavigation = useCallback((path) => {
    console.log('Navigation attempt to:', path);
    
    // Vérifier que navigate est disponible
    if (typeof navigate === 'function') {
      navigate(path);
    } else {
      console.error('Navigation function not available');
      // Fallback : redirection vanilla
      window.location.href = path;
    }
  }, [navigate]);

  // WebSocket pour les mises à jour en temps réel
  useEffect(() => {
    if (realTimeUpdates) {
      const ws = new WebSocket('ws://localhost:8000/ws/documents/');
      
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'document_uploaded') {
          addNotification('📄 Nouveau document uploadé', 'info');
          loadDocuments();
        } else if (data.type === 'document_verified') {
          addNotification('✅ Document vérifié', 'success');
        }
      };

      return () => ws.close();
    }
  }, [realTimeUpdates]);

  // Chargement initial des documents
  useEffect(() => {
    loadDocuments();
    initializeDocumentTypes();
    
    if (autoRefresh) {
      const interval = setInterval(loadDocuments, 30000);
      setRefreshInterval(interval);
    }

    return () => {
      if (refreshInterval) clearInterval(refreshInterval);
    };
  }, [autoRefresh]);

  const loadDocuments = async () => {
    try {
      setLoading(true);
      setError('');
      
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (selectedType !== 'all') params.append('type', selectedType);
      if (dateRange.start) params.append('start_date', dateRange.start);
      if (dateRange.end) params.append('end_date', dateRange.end);

      const response = await api.get(`/users/admin/documents/?${params}`);
      
      setDocuments(response.data);
      updateStats(response.data);
      
    } catch (error) {
      console.error('❌ Erreur chargement documents:', error);
      setError('Erreur lors du chargement des documents');
      addNotification('❌ Erreur de chargement', 'error');
    } finally {
      setLoading(false);
    }
  };

  const initializeDocumentTypes = () => {
    const types = [
      { value: 'all', label: 'Tous les types', icon: '📁', color: '#6366f1' },
      { value: 'identity', label: "Pièces d'identité", icon: '🆔', color: '#10b981' },
      { value: 'academic', label: "Relevés de notes", icon: '📚', color: '#f59e0b' },
      { value: 'financial', label: "Relevés bancaires", icon: '💰', color: '#ef4444' },
      { value: 'residence', label: "Justificatifs de domicile", icon: '🏠', color: '#8b5cf6' },
      { value: 'other', label: "Autres documents", icon: '📄', color: '#64748b' }
    ];
    setDocumentTypes(types);
  };

  const updateStats = (docs) => {
    const newStats = {
      total: docs.length,
      verified: docs.filter(d => d.is_verified).length,
      pending: docs.filter(d => !d.is_verified && !d.is_rejected).length,
      rejected: docs.filter(d => d.is_rejected).length
    };
    setStats(newStats);
  };

  const addNotification = (message, type = 'info') => {
    const id = Date.now();
    const notification = { id, message, type, timestamp: new Date() };
    setNotifications(prev => [notification, ...prev.slice(0, 4)]);
    
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  };

  // FONCTIONS DE GESTION DES DOCUMENTS AVANCÉES
  const handleView = async (documentId, filename, fileUrl) => {
    try {
      setViewing(prev => ({ ...prev, [documentId]: true }));
      
      const fullFileUrl = `http://localhost:8000${fileUrl}`;
      const fileExtension = filename.split('.').pop()?.toLowerCase();
      
      if (['pdf'].includes(fileExtension)) {
        window.open(fullFileUrl, '_blank');
      } else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExtension)) {
        setDocumentPreview({ url: fullFileUrl, type: 'image', name: filename });
        setShowPreviewModal(true);
      } else {
        await handleDownload(documentId, filename);
      }
      
    } catch (error) {
      console.error('❌ Erreur ouverture document:', error);
      addNotification(`❌ Erreur d'ouverture: ${filename}`, 'error');
    } finally {
      setViewing(prev => ({ ...prev, [documentId]: false }));
    }
  };

  const handleDownload = async (documentId, filename) => {
    try {
      setDownloading(prev => ({ ...prev, [documentId]: true }));

      const response = await api.get(`/users/documents/download/${documentId}/`, {
        responseType: 'blob',
        timeout: 30000
      });

      const blob = new Blob([response.data]);
      const blobUrl = window.URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.style.display = 'none';
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      window.URL.revokeObjectURL(blobUrl);
      addNotification(`📥 Téléchargement réussi: ${filename}`, 'success');
      
    } catch (error) {
      console.error('❌ Erreur téléchargement:', error);
      addNotification(`❌ Échec du téléchargement: ${filename}`, 'error');
      throw error;
    } finally {
      setDownloading(prev => ({ ...prev, [documentId]: false }));
    }
  };

  const handleVerify = async (documentId, bulk = false) => {
    try {
      setProcessingAction(`verify-${documentId}`);
      
      const response = await api.post(`/users/admin/documents/${documentId}/admin-verify/`);
      
      if (!bulk) {
        await loadDocuments();
        addNotification('✅ Document vérifié avec succès!', 'success');
      }
      
      return { success: true, data: response.data };
    } catch (error) {
      console.error('❌ Erreur vérification:', error);
      if (!bulk) {
        addNotification('❌ Erreur lors de la vérification', 'error');
      }
      return { success: false, error };
    } finally {
      setProcessingAction(null);
    }
  };

  const handleReject = async (documentId, reason, bulk = false) => {
    if (!reason.trim() && !bulk) {
      addNotification('⚠️ Veuillez saisir une raison de rejet', 'warning');
      return;
    }

    try {
      setProcessingAction(`reject-${documentId}`);
      
      const response = await api.post(`/users/admin/documents/${documentId}/admin-reject/`, {
        reason: reason || 'Rejet en masse'
      });
      
      if (!bulk) {
        await loadDocuments();
        setShowRejectModal(false);
        setRejectReason('');
        setSelectedDocument(null);
        addNotification('❌ Document rejeté avec succès!', 'warning');
      }
      
      return { success: true, data: response.data };
    } catch (error) {
      console.error('❌ Erreur rejet:', error);
      if (!bulk) {
        addNotification('❌ Erreur lors du rejet', 'error');
      }
      return { success: false, error };
    } finally {
      setProcessingAction(null);
    }
  };

  // ACTIONS EN MASSE AVEC PROGRESSION
  const handleBulkAction = async () => {
    if (selectedDocuments.size === 0) {
      addNotification('⚠️ Aucun document sélectionné', 'warning');
      return;
    }

    if (!bulkAction) {
      addNotification('⚠️ Veuillez sélectionner une action', 'warning');
      return;
    }

    try {
      const documentIds = Array.from(selectedDocuments);
      let successCount = 0;
      let errorCount = 0;

      setProcessingAction('bulk');
      setActionProgress(0);

      addNotification(`⚡ Traitement de ${documentIds.length} documents...`, 'info');

      for (let i = 0; i < documentIds.length; i++) {
        const docId = documentIds[i];
        let result;
        
        if (bulkAction === 'verify') {
          result = await handleVerify(docId, true);
        } else if (bulkAction === 'reject') {
          result = await handleReject(docId, 'Rejet en masse', true);
        }

        if (result.success) {
          successCount++;
        } else {
          errorCount++;
        }

        setActionProgress(((i + 1) / documentIds.length) * 100);
      }

      await loadDocuments();
      setSelectedDocuments(new Set());
      setShowBulkModal(false);
      setBulkAction('');

      addNotification(
        `📊 Action en masse terminée: ${successCount} succès, ${errorCount} échecs`,
        errorCount === 0 ? 'success' : 'warning'
      );

    } catch (error) {
      console.error('❌ Erreur action en masse:', error);
      addNotification('❌ Erreur lors de l\'action en masse', 'error');
    } finally {
      setProcessingAction(null);
      setActionProgress(0);
    }
  };

  const toggleDocumentSelection = (documentId) => {
    setSelectedDocuments(prev => {
      const newSelection = new Set(prev);
      if (newSelection.has(documentId)) {
        newSelection.delete(documentId);
      } else {
        newSelection.add(documentId);
      }
      return newSelection;
    });
  };

  const selectAllDocuments = () => {
    if (selectedDocuments.size === filteredDocuments.length) {
      setSelectedDocuments(new Set());
    } else {
      setSelectedDocuments(new Set(filteredDocuments.map(doc => doc.id)));
    }
  };

  // FONCTIONS DE REJET RAPIDE
  const handleQuickReject = (reason) => {
    setRejectReason(reason);
    setShowQuickReasons(false);
  };

  // FILTRES ET TRI AVANCÉS - CORRIGÉ
  const filteredDocuments = useMemo(() => {
    let filtered = documents.filter(doc => {
      if (filter === 'verified' && !doc.is_verified) return false;
      if (filter === 'unverified' && doc.is_verified) return false;
      if (filter === 'rejected' && !doc.is_rejected) return false;
      
      if (selectedType !== 'all' && doc.document_type !== selectedType) return false;
      
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        const matchesStudent = doc.student_name?.toLowerCase().includes(searchLower);
        const matchesFilename = doc.original_filename?.toLowerCase().includes(searchLower);
        const matchesType = getDisplayType(doc).toLowerCase().includes(searchLower);
        
        if (!matchesStudent && !matchesFilename && !matchesType) return false;
      }
      
      return true;
    });

    filtered.sort((a, b) => {
      let aValue, bValue;
      
      switch (sortBy) {
        case 'name':
          aValue = a.student_name || '';
          bValue = b.student_name || '';
          break;
        case 'type':
          aValue = getDisplayType(a);
          bValue = getDisplayType(b);
          break;
        case 'size':
          aValue = a.file_size || 0;
          bValue = b.file_size || 0;
          break;
        case 'date':
        default:
          aValue = new Date(a.uploaded_at);
          bValue = new Date(b.uploaded_at);
      }
      
      if (sortOrder === 'desc') {
        return aValue < bValue ? 1 : -1;
      } else {
        return aValue > bValue ? 1 : -1;
      }
    });

    return filtered;
  }, [documents, filter, searchTerm, sortBy, sortOrder, selectedType]);

  const exportDocuments = () => {
    const dataToExport = filteredDocuments.map(doc => ({
      'Étudiant': doc.student_name,
      'Type de document': getDisplayType(doc),
      'Fichier': doc.original_filename,
      'Taille': formatFileSize(doc.file_size),
      'Date d\'upload': new Date(doc.uploaded_at).toLocaleDateString('fr-FR'),
      'Statut': doc.is_verified ? 'Vérifié' : doc.is_rejected ? 'Rejeté' : 'En attente',
      'Vérifié par': doc.verified_by_name || 'N/A',
      'Date de vérification': doc.verified_at ? new Date(doc.verified_at).toLocaleDateString('fr-FR') : 'N/A'
    }));

    const csv = [
      Object.keys(dataToExport[0]).join(','),
      ...dataToExport.map(row => Object.values(row).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `documents-export-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
    
    addNotification('📊 Export CSV généré avec succès', 'success');
  };

  // COMPOSANT DOCUMENT CARD ULTRA-DÉVELOPPÉ
  const DocumentCard = ({ document }) => {
    const documentIcon = getDocumentIcon(document.document_type);
    const documentTypeLabel = getDisplayType(document);
    const isViewing = viewing[document.id] || false;
    const isDownloading = downloading[document.id] || false;
    const isSelected = selectedDocuments.has(document.id);
    const isProcessing = processingAction === `verify-${document.id}` || processingAction === `reject-${document.id}`;

    return (
      <div className={`admin-document-card premium ${document.is_verified ? 'verified' : document.is_rejected ? 'rejected' : 'unverified'} fade-in`}>
        {/* En-tête avec sélection et statut */}
        <div className="document-header premium">
          <div className="selection-section">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => toggleDocumentSelection(document.id)}
              className="document-checkbox"
              disabled={isProcessing}
            />
          </div>
          <div className="document-type premium">
            <span className="type-icon premium">
              {documentIcon}
            </span>
            <span className="type-label premium">
              {documentTypeLabel}
            </span>
          </div>
          <div className={`verification-status premium ${
            document.is_verified ? 'verified' : 
            document.is_rejected ? 'rejected' : 'pending'
          }`}>
            {document.is_verified ? '✅ Vérifié' : 
             document.is_rejected ? '❌ Rejeté' : '⏳ En attente'}
          </div>
        </div>

        {/* Informations détaillées du document */}
        <div className="document-info premium">
          <div className="info-grid">
            <div className="info-item">
              <span className="info-label">👤 Étudiant:</span>
              <span className="info-value">{document.student_name || 'Non spécifié'}</span>
            </div>
            <div className="info-item">
              <span className="info-label">📁 Fichier:</span>
              <span className="info-value" title={document.original_filename}>
                {document.original_filename}
              </span>
            </div>
            <div className="info-item">
              <span className="info-label">💾 Taille:</span>
              <span className="info-value">{formatFileSize(document.file_size)}</span>
            </div>
            <div className="info-item">
              <span className="info-label">📅 Uploadé:</span>
              <span className="info-value">
                {getTimeAgo(document.uploaded_at)}
              </span>
            </div>
            {document.is_verified && document.verified_by_name && (
              <div className="info-item">
                <span className="info-label">✅ Vérifié par:</span>
                <span className="info-value">{document.verified_by_name}</span>
              </div>
            )}
            {document.is_rejected && document.rejection_reason && (
              <div className="info-item">
                <span className="info-label">❌ Raison rejet:</span>
                <span className="info-value rejection-reason" title={document.rejection_reason}>
                  {document.rejection_reason}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Barre de progression pour les actions */}
        {isProcessing && (
          <div className="action-progress-bar">
            <div className="progress-fill" style={{ width: '100%' }}></div>
          </div>
        )}

        {/* Actions avec états de chargement */}
        <div className="document-actions premium">
          <button 
            className="btn-action premium btn-view premium"
            onClick={() => handleView(document.id, document.original_filename, document.file)}
            disabled={isViewing || isProcessing}
            title="Voir le document"
          >
            {isViewing ? '⏳' : '👁️'} {isViewing ? 'Ouverture...' : 'Voir'}
          </button>
          
          <button 
            className="btn-action premium btn-download premium"
            onClick={() => handleDownload(document.id, document.original_filename)}
            disabled={isDownloading || isProcessing}
            title="Télécharger le document"
          >
            {isDownloading ? '⏳' : '📥'} {isDownloading ? 'Télé...' : 'Télé.'}
          </button>
          
          {!document.is_verified && !document.is_rejected && (
            <>
              <button 
                className="btn-action premium btn-verify premium"
                onClick={() => handleVerify(document.id)}
                disabled={isProcessing}
                title="Marquer comme vérifié"
              >
                {processingAction === `verify-${document.id}` ? '⏳' : '✅'} 
                {processingAction === `verify-${document.id}` ? '...' : 'Approuver'}
              </button>
              <button 
                className="btn-action premium btn-reject premium"
                onClick={() => {
                  setSelectedDocument(document);
                  setShowRejectModal(true);
                }}
                disabled={isProcessing}
                title="Rejeter le document"
              >
                ❌ Rejeter
              </button>
            </>
          )}
          
          {(document.is_verified || document.is_rejected) && (
            <button className="btn-action premium btn-verified premium" disabled>
              {document.is_verified ? '✅ Vérifié' : '❌ Rejeté'}
            </button>
          )}
        </div>
      </div>
    );
  };

  // RENDER PRINCIPAL AVEC TOUTES LES FONCTIONNALITÉS
  return (
    <div className="admin-documents-container premium">
      {/* Système de Notifications */}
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

      {/* SUPPRIMER LE HEADER INTERNE SI hideHeader EST TRUE */}
      {!hideHeader && (
        <header className="admin-documents-header premium">
          <div className="header-content premium">
            <div className="header-main">
              <h1>📁 Gestion des Documents</h1>
              <p>Vérification et validation des documents étudiants</p>
            </div>
            <div className="header-controls">
              <button 
                className={`btn-control premium ${autoRefresh ? 'active' : ''}`}
                onClick={() => setAutoRefresh(!autoRefresh)}
                title="Auto-actualisation toutes les 30 secondes"
              >
                {autoRefresh ? '🔄 Activé' : '⏸️ Désactivé'}
              </button>
              <button 
                className={`btn-control premium ${realTimeUpdates ? 'active' : ''}`}
                onClick={() => setRealTimeUpdates(!realTimeUpdates)}
                title="Mises à jour en temps réel"
              >
                {realTimeUpdates ? '⚡ Activé' : '🔌 Désactivé'}
              </button>
              <button 
                className="btn-control premium"
                onClick={exportDocuments}
                title="Exporter en CSV"
              >
                📊 Exporter
              </button>
            </div>
          </div>
          <button 
            className="btn-back premium"
            onClick={() => handleNavigation('/admin')}
          >
            ← Retour au Dashboard
          </button>
        </header>
      )}

      {/* Statistiques Avancées avec Animations */}
      <div className="documents-stats premium">
        <div className="stat-card premium total">
          <span className="stat-number premium">{stats.total}</span>
          <span className="stat-label premium">Total Documents</span>
        </div>
        <div className="stat-card premium verified">
          <span className="stat-number premium">{stats.verified}</span>
          <span className="stat-label premium">Vérifiés</span>
        </div>
        <div className="stat-card premium pending">
          <span className="stat-number premium">{stats.pending}</span>
          <span className="stat-label premium">En Attente</span>
        </div>
        <div className="stat-card premium rejected">
          <span className="stat-number premium">{stats.rejected}</span>
          <span className="stat-label premium">Rejetés</span>
        </div>
        <div className="stat-card premium selection">
          <span className="stat-number premium">{selectedDocuments.size}</span>
          <span className="stat-label premium">Sélectionnés</span>
        </div>
      </div>

      {/* Barre de Contrôle Ultra-Complete */}
      <div className="control-bar premium">
        {/* Recherche Avancée */}
        <div className="search-section">
          <div className="search-input-wrapper">
            <span className="search-icon">🔍</span>
            <input
              type="text"
              placeholder="Rechercher par étudiant, fichier ou type..."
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

        {/* Filtres Rapides */}
        <div className="quick-filters">
          <button 
            className={`filter-btn premium ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            📋 Tous ({stats.total})
          </button>
          <button 
            className={`filter-btn premium ${filter === 'unverified' ? 'active' : ''}`}
            onClick={() => setFilter('unverified')}
          >
            ⏳ En attente ({stats.pending})
          </button>
          <button 
            className={`filter-btn premium ${filter === 'verified' ? 'active' : ''}`}
            onClick={() => setFilter('verified')}
          >
            ✅ Vérifiés ({stats.verified})
          </button>
          <button 
            className={`filter-btn premium ${filter === 'rejected' ? 'active' : ''}`}
            onClick={() => setFilter('rejected')}
          >
            ❌ Rejetés ({stats.rejected})
          </button>
        </div>

        {/* Contrôles Avancés */}
        <div className="advanced-controls">
          <button 
            className="btn-advanced"
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
          >
            {showAdvancedFilters ? '▲' : '▼'} Filtres Avancés
          </button>

          {/* Actions en Masse */}
          {selectedDocuments.size > 0 && (
            <div className="bulk-actions-section">
              <select 
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                className="bulk-action-select"
              >
                <option value="">Actions en masse...</option>
                <option value="verify">✅ Tout vérifier ({selectedDocuments.size})</option>
                <option value="reject">❌ Tout rejeter ({selectedDocuments.size})</option>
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
      </div>

      {/* Filtres Avancés */}
      {showAdvancedFilters && (
        <div className="advanced-filters premium">
          <div className="filter-group">
            <label>📄 Type de document:</label>
            <select 
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="filter-select premium"
            >
              {documentTypes.map(type => (
                <option key={type.value} value={type.value}>
                  {type.icon} {type.label}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label>🔃 Trier par:</label>
            <select 
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="filter-select premium"
            >
              <option value="date">📅 Date d'upload</option>
              <option value="name">👤 Nom étudiant</option>
              <option value="type">📄 Type de document</option>
              <option value="size">💾 Taille du fichier</option>
            </select>
            <button 
              className="sort-order-btn"
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              title={sortOrder === 'asc' ? 'Tri croissant' : 'Tri décroissant'}
            >
              {sortOrder === 'asc' ? '↑' : '↓'}
            </button>
          </div>

          <div className="filter-group">
            <label>📅 Période:</label>
            <div className="date-range">
              <input
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                className="date-input"
              />
              <span>à</span>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                className="date-input"
              />
            </div>
          </div>

          <button 
            className="btn-apply-filters"
            onClick={loadDocuments}
          >
            🔄 Appliquer les filtres
          </button>
        </div>
      )}

      {/* En-tête de la grille avec sélection */}
      <div className="grid-header premium">
        <div className="selection-info">
          <input
            type="checkbox"
            checked={selectedDocuments.size === filteredDocuments.length && filteredDocuments.length > 0}
            onChange={selectAllDocuments}
            className="select-all-checkbox"
            disabled={filteredDocuments.length === 0}
          />
          <span className="selection-text">
            {selectedDocuments.size > 0 
              ? `${selectedDocuments.size} document(s) sélectionné(s) sur ${filteredDocuments.length}` 
              : `${filteredDocuments.length} document(s) trouvé(s)`
            }
          </span>
        </div>
        
        <div className="grid-actions">
          <button 
            className="btn-refresh"
            onClick={loadDocuments}
            title="Actualiser la liste"
            disabled={loading}
          >
            {loading ? '⏳' : '🔄'} {loading ? 'Chargement...' : 'Actualiser'}
          </button>
        </div>
      </div>

      {/* Barre de progression pour actions en masse */}
      {processingAction === 'bulk' && (
        <div className="bulk-progress-bar premium">
          <div className="progress-info">
            <span>Traitement en cours... ({Math.round(actionProgress)}%)</span>
            <span>{actionProgress === 100 ? 'Finalisation...' : 'Veuillez patienter'}</span>
          </div>
          <div className="progress-track">
            <div 
              className="progress-fill" 
              style={{ width: `${actionProgress}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* Grille de Documents Ultra-Développée */}
      <div className="documents-grid premium">
        {filteredDocuments.length > 0 ? (
          filteredDocuments.map(document => (
            <DocumentCard key={document.id} document={document} />
          ))
        ) : (
          <div className="no-documents premium">
            <div className="no-documents-icon premium">📭</div>
            <h3>Aucun document trouvé</h3>
            <p>Aucun document ne correspond aux critères de recherche</p>
            <button 
              className="btn-clear-filters"
              onClick={() => {
                setSearchTerm('');
                setFilter('all');
                setSelectedType('all');
                setDateRange({ start: '', end: '' });
                setShowAdvancedFilters(false);
              }}
            >
              🔄 Réinitialiser les filtres
            </button>
          </div>
        )}
      </div>

      {/* Modal de Rejet Ultra-Complete */}
      {showRejectModal && selectedDocument && (
        <div className="modal-overlay premium">
          <div className="reject-modal premium">
            <div className="modal-header premium">
              <h3>❌ Rejeter le document</h3>
              <button 
                className="close-modal premium" 
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectReason('');
                  setSelectedDocument(null);
                }}
              >
                ×
              </button>
            </div>
            
            <div className="modal-content premium">
              <div className="document-summary">
                <div className="summary-item">
                  <strong>👤 Étudiant:</strong> {selectedDocument.student_name}
                </div>
                <div className="summary-item">
                  <strong>📄 Type:</strong> {getDisplayType(selectedDocument)}
                </div>
                <div className="summary-item">
                  <strong>📁 Fichier:</strong> {selectedDocument.original_filename}
                </div>
                <div className="summary-item">
                  <strong>💾 Taille:</strong> {formatFileSize(selectedDocument.file_size)}
                </div>
                <div className="summary-item">
                  <strong>📅 Uploadé:</strong> {getTimeAgo(selectedDocument.uploaded_at)}
                </div>
              </div>
              
              <div className="reject-reason-section">
                <div className="section-header">
                  <label htmlFor="rejectReason">Raison du rejet:</label>
                  <button 
                    className="btn-quick-reasons"
                    onClick={() => setShowQuickReasons(!showQuickReasons)}
                    type="button"
                  >
                    💡 Raisons rapides {showQuickReasons ? '▲' : '▼'}
                  </button>
                </div>

                {showQuickReasons && (
                  <div className="quick-reasons-grid">
                    {quickRejectReasons.map((reason, index) => (
                      <button
                        key={index}
                        className="quick-reason-btn"
                        onClick={() => handleQuickReject(reason)}
                        type="button"
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  id="rejectReason"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Expliquez en détail pourquoi ce document est rejeté... (Minimum 10 caractères)"
                  rows="5"
                  className="reject-textarea"
                />
                <div className="character-count">
                  {rejectReason.length}/500 caractères
                  {rejectReason.length < 10 && (
                    <span className="count-warning"> (Minimum 10 caractères requis)</span>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-actions premium">
              <button 
                className="btn-cancel premium"
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectReason('');
                  setSelectedDocument(null);
                }}
                disabled={processingAction === `reject-${selectedDocument.id}`}
              >
                ↩️ Annuler
              </button>
              <button 
                className="btn-confirm-reject premium"
                onClick={() => handleReject(selectedDocument.id, rejectReason)}
                disabled={!rejectReason.trim() || rejectReason.length < 10 || processingAction === `reject-${selectedDocument.id}`}
              >
                {processingAction === `reject-${selectedDocument.id}` ? (
                  <>
                    ⏳ Traitement...
                  </>
                ) : (
                  <>
                    ❌ Confirmer le rejet
                  </>
                )}
              </button>
            </div>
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
                  <h4>Action irréversible</h4>
                  <p>Vous êtes sur le point d'appliquer l'action <strong>{
                    bulkAction === 'verify' ? 'VÉRIFICATION' : 'REJET'
                  }</strong> à <strong>{selectedDocuments.size}</strong> document(s).</p>
                  <p>Cette action ne peut pas être annulée. Confirmez-vous cette opération ?</p>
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
                {processingAction === 'bulk' ? '⏳ Traitement...' : '⚡ Confirmer l\'action'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Prévisualisation */}
      {showPreviewModal && documentPreview && (
        <div className="modal-overlay premium">
          <div className="preview-modal premium">
            <div className="modal-header premium">
              <h3>👁️ Aperçu: {documentPreview.name}</h3>
              <button className="close-modal premium" onClick={() => setShowPreviewModal(false)}>×</button>
            </div>
            <div className="modal-content premium">
              {documentPreview.type === 'image' ? (
                <img src={documentPreview.url} alt="Aperçu" className="document-preview" />
              ) : (
                <iframe src={documentPreview.url} className="document-preview" title="Aperçu du document" />
              )}
            </div>
            <div className="modal-actions premium">
              <button 
                className="btn-download premium"
                onClick={() => {
                  // Télécharger le document depuis l'aperçu
                  const link = document.createElement('a');
                  link.href = documentPreview.url;
                  link.download = documentPreview.name;
                  link.click();
                }}
              >
                📥 Télécharger
              </button>
              <button 
                className="btn-close-preview premium"
                onClick={() => setShowPreviewModal(false)}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDocuments;