  // src/components/AdminApplications.js - VERSION CORRIGÉE AVEC BONNES URLs
  import React, { useState, useEffect } from 'react';
  import api from '../api';
  import './AdminApplications.css';

  const AdminApplications = ({ hideHeader = false }) => {
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedApplication, setSelectedApplication] = useState(null);
    const [stats, setStats] = useState({});
    const [filters, setFilters] = useState({
      status: 'all',
      scholarship_type: 'all',
      search: ''
    });
    const [updatingApplicationId, setUpdatingApplicationId] = useState(null);

    const STATUS_CONFIG = {
      draft: { label: 'Brouillon', color: '#6c757d', icon: '📝' },
      submitted: { label: 'Soumise', color: '#0dcaf0', icon: '📤' },
      under_review: { label: 'En examen', color: '#ffc107', icon: '🔍' },
      approved: { label: 'Approuvée', color: '#198754', icon: '✅' },
      rejected: { label: 'Rejetée', color: '#dc3545', icon: '❌' },
      needs_info: { label: 'Infos requises', color: '#0d6efd', icon: 'ℹ️' }
    };

    const SCHOLARSHIP_TYPES = [
      { value: 'merit', label: 'Bourse au Mérite' },
      { value: 'social', label: 'Bourse Sociale' },
      { value: 'excellence', label: 'Bourse d\'Excellence' },
      { value: 'sport', label: 'Bourse Sportive' },
      { value: 'international', label: 'Bourse Internationale' },
      { value: 'research', label: 'Bourse de Recherche' }
    ];

    // === FONCTIONS DE NOTIFICATION ===
    const createStudentNotification = async (application, newStatus, decisionNotes = '') => {
      try {
        const notificationData = {
          student_id: application.student_id,
          title: `Mise à jour de votre demande: ${application.title}`,
          message: generateStudentMessage(application, newStatus, decisionNotes),
          notification_type: getStudentNotificationType(newStatus),
          related_application: application.id,
          is_important: true,
          created_at: new Date().toISOString(),
          read: false
        };

        console.log('📨 Création notification étudiant:', notificationData);
        saveStudentNotification(application.student_id, notificationData);
        
        return true;
      } catch (error) {
        console.error('❌ Erreur création notification:', error);
        return false;
      }
    };

    const saveStudentNotification = (studentId, notificationData) => {
      try {
        const storageKey = `student_notifications_${studentId}`;
        const existingNotifications = JSON.parse(localStorage.getItem(storageKey) || '[]');
        
        const newNotification = {
          id: Date.now(),
          ...notificationData,
          stored_locally: true
        };
        
        const updatedNotifications = [newNotification, ...existingNotifications];
        localStorage.setItem(storageKey, JSON.stringify(updatedNotifications));
        
        console.log('💾 Notification étudiante sauvegardée:', studentId);
      } catch (error) {
        console.error('❌ Erreur sauvegarde notification étudiante:', error);
      }
    };

    const generateStudentMessage = (application, newStatus, decisionNotes) => {
      const baseMessages = {
        'under_review': `Votre demande "${application.title}" est maintenant en cours d'examen.`,
        'approved': `🎉 Félicitations ! Votre demande "${application.title}" a été approuvée. Montant accordé: ${parseFloat(application.amount_requested).toLocaleString()} `,
        'rejected': `Votre demande "${application.title}" n'a pas pu être approuvée.`,
        'needs_info': `Des informations supplémentaires sont nécessaires pour traiter votre demande "${application.title}".`
      };

      let message = baseMessages[newStatus] || `Votre demande "${application.title}" a été mise à jour.`;
      
      if (decisionNotes) {
        message += ` Notes: ${decisionNotes}`;
      }

      return message;
    };

    // === CHARGEMENT DES DONNÉES ===
    const loadApplications = async () => {
      try {
        setLoading(true);

        console.log("📡 Fetching admin applications from API…");

        // FIX: Correct endpoint
        const response = await api.get('/users/admin/applications/');

        if (!response.data) {
          throw new Error("❌ API returned no data");
        }

        console.log("✅ Admin applications loaded:", response.data.length);

        // Normalize data
        const apps = response.data.map(app => ({
          ...app,
          student_id: app.student || app.student_id, // ✅ AJOUT
          student_name:
            app.student_name ||
            (app.student ? `${app.student.first_name} ${app.student.last_name}` : "Inconnu"),
          student_email: app.student_email || app.student?.email || null, // ✅ AJOUT
          reviewed_by_name:
            app.reviewed_by_name ||
            (app.reviewed_by ? `${app.reviewed_by.first_name} ${app.reviewed_by.last_name}` : null),
          amount_requested: String(app.amount_requested || "0"),
          final_amount: app.final_amount !== null ? String(app.final_amount) : null,
          last_updated: new Date().toISOString()
        }));

        setApplications(apps);
        calculateStats(apps);
      } catch (error) {
        console.error("❌ Error loading applications:", error);
        showToast(
          'error',
          "❌ Impossible de charger les demandes. Vérifiez le serveur."
        );
      } finally {
        setLoading(false);
      }
    };


    const calculateStats = (apps) => {
      const stats = {
        total: apps.length,
        draft: apps.filter(app => app.status === 'draft').length,
        submitted: apps.filter(app => app.status === 'submitted').length,
        under_review: apps.filter(app => app.status === 'under_review').length,
        approved: apps.filter(app => app.status === 'approved').length,
        rejected: apps.filter(app => app.status === 'rejected').length,
        needs_info: apps.filter(app => app.status === 'needs_info').length,
        total_amount: apps.reduce((sum, app) => sum + parseFloat(app.amount_requested || 0), 0),
        approved_amount: apps.reduce((sum, app) => sum + parseFloat(app.final_amount || 0), 0)
      };
      setStats(stats);
    };

    // === FONCTION PRINCIPALE DE MISE À JOUR ===
    const updateApplicationStatus = async (applicationId, newStatus, decisionNotes = '') => {
      if (!applicationId) {
        showToast('error', '❌ ID de la demande manquant');
        return;
      }

      setUpdatingApplicationId(applicationId);

      try {
        console.log(`🔄 Mise à jour application ${applicationId} -> ${newStatus}`);

        // Récupération de l'application locale
        const application = applications.find(app => app.id === applicationId);
        if (!application) {
          showToast('error', '❌ Demande introuvable');
          return;
        }

        // Validation des transitions de statut
        const validTransitions = {
          submitted: ['under_review'],
          under_review: ['approved', 'rejected', 'needs_info'],
          approved: ['under_review'],
          rejected: ['under_review'],
          needs_info: ['under_review']
        };

        if (!validTransitions[application.status]?.includes(newStatus)) {
          showToast(
            'warning',
            `⚠️ Transition impossible de "${STATUS_CONFIG[application.status].label}" vers "${STATUS_CONFIG[newStatus].label}"`
          );
          return;
        }

        // Préparer les données pour le backend
        const updateData = {
          status: newStatus,
          decision_notes: decisionNotes || `Statut changé à ${newStatus}`,
          final_amount:
            newStatus === 'approved' ? parseFloat(application.amount_requested) :
            newStatus === 'rejected' ? 0 : null
        };

        console.log("📝 Données envoyées au backend:", updateData);

        // Endpoint correct
        const endpoint = `/users/admin/applications/${applicationId}/update-status/`;

        // Appel API PUT
        const response = await api.put(endpoint, updateData);

        console.log("✅ Réponse serveur:", response.data);

        // Mettre à jour l’état local
        const updatedApplication = {
          ...application,
          ...response.data,
          last_updated: new Date().toISOString()
        };

        const updatedApplications = applications.map(app =>
          app.id === applicationId ? updatedApplication : app
        );

        setApplications(updatedApplications);

        // Recalculer les stats
        calculateStats(updatedApplications);

        // Créer notification étudiante
        await createStudentNotification(application, newStatus, decisionNotes);

        // Afficher toast local
        showSuccessNotification(newStatus, application.title, application.amount_requested);

        setSelectedApplication(null);

        if (newStatus === 'under_review') {
          showToast('info', `🔍 La demande "${application.title}" est maintenant en examen`);
        }

        if (newStatus === 'approved') {
          showToast(
            'success',
            `✅ Demande "${application.title}" approuvée (${parseFloat(application.amount_requested).toLocaleString()} )`
          );
        }

        if (newStatus === 'rejected') {
          showToast(
            'error',
            `❌ Demande "${application.title}" rejetée`
          );
        }

        if (newStatus === 'needs_info') {
          showToast(
            'info',
            `ℹ️ Informations supplémentaires demandées pour "${application.title}"`
          );
        }
      } catch (error) {
        console.error("❌ Erreur API updateApplicationStatus:", error);
        showToast(
          'error',
          "❌ Échec de la mise à jour. Veuillez réessayer."
        );
      } finally {
        setUpdatingApplicationId(null);
      }
    };



    // === FONCTIONS UTILITAIRES ===
    const getStatusMessage = (status) => {
      const messages = {
        'under_review': 'mise en examen',
        'approved': 'approuvée', 
        'rejected': 'rejetée',
        'needs_info': 'nécessite des informations supplémentaires'
      };
      return messages[status] || 'mise à jour';
    };

    const getStudentNotificationType = (status) => {
      const types = {
        'under_review': 'application_under_review',
        'approved': 'application_approved',
        'rejected': 'application_rejected',
        'needs_info': 'application_info_request'
      };
      return types[status] || 'system_alert';
    };

    const showToast = (type, message) => {
      const toast = document.createElement('div');
      toast.className = `toast-notification ${type}`;

      toast.innerHTML = `
        <span class="toast-message">${message}</span>
        <button class="toast-close">×</button>
      `;

      toast.querySelector('.toast-close').onclick = () => toast.remove();

      document.body.appendChild(toast);

      setTimeout(() => {
        toast.remove();
      }, 4000);
    };

    const showSuccessNotification = (status, title, amount) => {
      let message = '';
      
      switch (status) {
        case 'under_review':
          message = `🔍 Demande "${title}" est maintenant en examen`;
          break;
        case 'approved':
          message = `✅ Demande "${title}" approuvée - Montant: ${parseFloat(amount).toLocaleString()}`;
          break;
        case 'rejected':
          message = `❌ Demande "${title}" rejetée`;
          break;
        case 'needs_info':
          message = `ℹ️ Informations supplémentaires demandées pour "${title}"`;
          break;
        default:
          message = `🔄 Statut de "${title}" modifié`;
      }

      const toast = document.createElement('div');
      toast.className = `success-toast ${status}`;
      toast.innerHTML = `
        <div class="toast-content">
          <span class="toast-icon">${STATUS_CONFIG[status].icon}</span>
          <span class="toast-message">${message}</span>
          <button class="toast-close" onclick="this.parentElement.parentElement.remove()">×</button>
        </div>
      `;
      
      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 5000);
    };

    const filteredApplications = applications.filter(app => {
      if (filters.status !== 'all' && app.status !== filters.status) return false;
      if (filters.scholarship_type !== 'all' && app.scholarship_type !== filters.scholarship_type) return false;
      if (filters.search && !app.title.toLowerCase().includes(filters.search.toLowerCase()) && 
          !app.student_name.toLowerCase().includes(filters.search.toLowerCase())) return false;
      return true;
    });

    // Effet de chargement initial
    useEffect(() => {
      loadApplications();
      console.log("🔥 APPS CHARGÉES =", applications);
    }, []);

    useEffect(() => {
      const handleEscape = (e) => {
        if (e.key === 'Escape' && selectedApplication) {
          setSelectedApplication(null);
        }
      };

      // Gérer le scroll du body
      if (selectedApplication) {
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', handleEscape);
      } else {
        document.body.style.overflow = 'auto';
      }

      return () => {
        document.body.style.overflow = 'auto';
        document.removeEventListener('keydown', handleEscape);
      };
    }, [selectedApplication]);

    // Composants d'interface
    const StatCard = ({ title, value, color, icon, subtitle }) => (
      <div className="admin-stat-card" style={{ borderLeftColor: color }}>
        <div className="stat-header">
          <span className="stat-icon">{icon}</span>
          <span className="stat-value">{value}</span>
        </div>
        <div className="stat-title">{title}</div>
        {subtitle && <div className="stat-subtitle">{subtitle}</div>}
      </div>
    );

    const ApplicationRow = ({ application }) => (
      <div className="application-row">
        <div className="application-info">
          <div className="application-main">
            <h4>{application.title}</h4>
            <div className="application-meta">
              <span className="student-name">👤 {application.student_name}</span>
              <span className="application-date">
                Soumis le: {new Date(application.submitted_at).toLocaleDateString()}
              </span>
              {application.reviewed_at && (
                <span className="reviewed-date">
                  Examiné le: {new Date(application.reviewed_at).toLocaleDateString()}
                </span>
              )}
            </div>
            <p className="application-description">{application.description}</p>
          </div>
          
          <div className="application-details">
            <div className="detail-group">
              <span className="detail-label">Type:</span>
              <span className="detail-value">
                {SCHOLARSHIP_TYPES.find(t => t.value === application.scholarship_type)?.label}
              </span>
            </div>
            <div className="detail-group">
              <span className="detail-label">Score:</span>
              <span className="detail-value">{application.score ?? '—'}</span>
            </div>
            <div className="detail-group">
              <span className="detail-label">Montant demandé:</span>
              <span className="detail-value">{parseFloat(application.amount_requested || 0).toLocaleString()} </span>
            </div>
            {application.final_amount !== null && application.final_amount !== undefined && (
              <div className="detail-group">
                <span className="detail-label">Montant accordé:</span>
                <span className={`detail-value ${application.status === 'approved' ? 'success' : 'rejected'}`}>
                  {parseFloat(application.final_amount).toLocaleString()} 
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="application-status-section">
          <div className="status-display">
            <span 
              className="status-badge"
              style={{ backgroundColor: STATUS_CONFIG[application.status].color }}
            >
              {STATUS_CONFIG[application.status].icon} {STATUS_CONFIG[application.status].label}
            </span>

          </div>

          <div className="application-actions">
            <button 
              className="btn btn-info"
              onClick={() => setSelectedApplication(application)}
              disabled={updatingApplicationId === application.id}
            >
              👁️ Voir
            </button>
            
            {application.status === 'submitted' && (
              <button 
                className="btn btn-warning"
                onClick={() => updateApplicationStatus(application.id, 'under_review')}
                disabled={updatingApplicationId === application.id}
              >
                {updatingApplicationId === application.id ? '⏳' : '🔍'} Examiner
              </button>
            )}
            
            {application.status === 'under_review' && (
              <>
                <button 
                  className="btn btn-success"
                  onClick={() => {
                    const confirmApprove = window.confirm(`Approuver la demande "${application.title}" pour ${parseFloat(application.amount_requested).toLocaleString()} ?\n\nL'étudiant sera notifié.`);
                    if (confirmApprove) {
                      updateApplicationStatus(application.id, 'approved', 'Demande approuvée après examen');
                    }
                  }}
                  disabled={updatingApplicationId === application.id}
                >
                  {updatingApplicationId === application.id ? '⏳' : '✅'} Approuver
                </button>
                <button 
                  className="btn btn-info"
                  onClick={() => {
                    const notes = prompt('Notes pour la demande d\'informations supplémentaires:');
                    if (notes) updateApplicationStatus(application.id, 'needs_info', notes);
                  }}
                  disabled={updatingApplicationId === application.id}
                >
                  {updatingApplicationId === application.id ? '⏳' : 'ℹ️'} Demander infos
                </button>
                <button 
                  className="btn btn-danger"
                  onClick={() => {
                    const confirmReject = window.confirm(`Rejeter la demande "${application.title}" ?\n\nL'étudiant sera notifié.`);
                    if (confirmReject) {
                      const notes = prompt('Raison du rejet:');
                      if (notes !== null) {
                        updateApplicationStatus(application.id, 'rejected', notes);
                      }
                    }
                  }}
                  disabled={updatingApplicationId === application.id}
                >
                  {updatingApplicationId === application.id ? '⏳' : '❌'} Rejeter
                </button>
              </>
            )}

            {(application.status === 'approved' || application.status === 'rejected') && (
              <button 
                className="btn btn-warning"
                onClick={() => {
                  const confirmReopen = window.confirm(`Rouvrir la demande "${application.title}" pour réexamen ?`);
                  if (confirmReopen) {
                    updateApplicationStatus(application.id, 'under_review', 'Réouverture pour réexamen');
                  }
                }}
                disabled={updatingApplicationId === application.id}
              >
                {updatingApplicationId === application.id ? '⏳' : '🔄'} Réexaminer
              </button>
            )}
          </div>
        </div>
      </div>
    );

    if (loading) {
      return (
        <div className="admin-applications-loading">
          <div className="loading-spinner"></div>
          <p>Chargement des demandes...</p>
        </div>
      );
    }

    return (
      <div className="admin-applications-container">
        {!hideHeader && (
          <div className="admin-applications-header">
            <h1>📋 Gestion des Demandes de Bourse</h1>
            <p>Examinez et gérez les demandes de bourse des étudiants</p>
            <div className="storage-info">
              <small>💾 Système de synchronisation activé - Les étudiants voient les changements immédiatement</small>
            </div>
          </div>
        )}

        {/* Statistiques */}
        <div className="admin-applications-stats">
          <StatCard 
            title="Total des demandes" 
            value={stats.total || 0} 
            color="#0d6efd" 
            icon="📋"
          />
          <StatCard 
            title="En attente" 
            value={stats.submitted || 0} 
            color="#ffc107" 
            icon="⏳"
          />
          <StatCard 
            title="En examen" 
            value={stats.under_review || 0} 
            color="#fd7e14" 
            icon="🔍"
          />
          <StatCard 
            title="Approuvées" 
            value={stats.approved || 0} 
            color="#198754" 
            icon="✅"
            subtitle={`${(stats.approved_amount || 0).toLocaleString()} `}
          />
          <StatCard 
            title="Rejetées" 
            value={stats.rejected || 0} 
            color="#dc3545" 
            icon="❌"
          />
        </div>

        {/* Filtres */}
        <div className="applications-filters">
          <div className="filter-group">
            <label>Statut:</label>
            <select 
              value={filters.status}
              onChange={(e) => setFilters(prev => ({...prev, status: e.target.value}))}
            >
              <option value="all">Tous les statuts</option>
              {Object.entries(STATUS_CONFIG).map(([value, config]) => (
                <option key={value} value={value}>{config.icon} {config.label}</option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label>Type de bourse:</label>
            <select 
              value={filters.scholarship_type}
              onChange={(e) => setFilters(prev => ({...prev, scholarship_type: e.target.value}))}
            >
              <option value="all">Tous les types</option>
              {SCHOLARSHIP_TYPES.map(type => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label>Recherche:</label>
            <input 
              type="text"
              placeholder="Rechercher par titre ou étudiant..."
              value={filters.search}
              onChange={(e) => setFilters(prev => ({...prev, search: e.target.value}))}
            />
          </div>

          <button className="btn btn-secondary" onClick={loadApplications}>
            🔄 Actualiser
          </button>

          
        </div>

        {/* Liste des demandes */}
        <div className="applications-list">
          {filteredApplications.length === 0 ? (
            <div className="no-applications">
              <div className="no-applications-icon">📋</div>
              <h3>Aucune demande trouvée</h3>
              <p>Aucune demande ne correspond aux critères de recherche</p>
            </div>
          ) : (
            filteredApplications.map(application => (
              <ApplicationRow key={application.id} application={application} />
            ))
          )}
        </div>

        {/* Modal de détail */}
        {selectedApplication && (
          <div className="application-modal-overlay">
            <div className="application-modal">
              <div className="modal-header">
                <h2>Détail de la demande</h2>
                <button 
                  className="btn-close"
                  onClick={() => setSelectedApplication(null)}
                >
                  ✕
                </button>
              </div>
              
              <div className="modal-content">
                <div className="application-detail">
                  <h3>{selectedApplication.title}</h3>
                  
                  <div className="detail-section">
                    <h4>Informations étudiant</h4>
                    <p><strong>Nom:</strong> {selectedApplication.student_name}</p>
                    <p><strong>Email:</strong> {selectedApplication.student_email}</p>
                    <p><strong>ID Étudiant:</strong> {selectedApplication.student_id}</p>
                  </div>

                  <div className="detail-section">
                    <h4>Détails de la demande</h4>
                    <p><strong>Type:</strong> {SCHOLARSHIP_TYPES.find(t => t.value === selectedApplication.scholarship_type)?.label}</p>
                    <p><strong>Score:</strong> {selectedApplication.score ?? '—'}</p>
                    <p><strong>Montant demandé:</strong> {parseFloat(selectedApplication.amount_requested || 0).toLocaleString()} </p>
                    {selectedApplication.final_amount !== null && (
                      <p><strong>Montant accordé:</strong> 
                        <span className={selectedApplication.status === 'approved' ? 'success' : 'rejected'}>
                          {parseFloat(selectedApplication.final_amount).toLocaleString()} 
                        </span>
                      </p>
                    )}
                    <p><strong>Description:</strong> {selectedApplication.description}</p>
                  </div>
                  <div className="detail-section">
                    <h4>Historique</h4>
                    <p><strong>Statut actuel:</strong> 
                      <span className="status-badge" style={{backgroundColor: STATUS_CONFIG[selectedApplication.status].color}}>
                        {STATUS_CONFIG[selectedApplication.status].icon} {STATUS_CONFIG[selectedApplication.status].label}
                      </span>
                    </p>
                    <p><strong>Soumis le:</strong> {new Date(selectedApplication.submitted_at).toLocaleString()}</p>
                    {selectedApplication.reviewed_at && (
                      <p><strong>Examiné le:</strong> {new Date(selectedApplication.reviewed_at).toLocaleString()}</p>
                    )}
                    {selectedApplication.reviewed_by_name && (
                      <p><strong>Dernière revue par:</strong> {selectedApplication.reviewed_by_name}</p>
                    )}
                    {selectedApplication.last_updated && (
                      <p><strong>Dernière mise à jour:</strong> {new Date(selectedApplication.last_updated).toLocaleString()}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-actions">
                <button 
                  className="btn btn-secondary"
                  onClick={() => setSelectedApplication(null)}
                >
                  Fermer
                </button>
                
                {selectedApplication.status === 'submitted' && (
                  <button 
                    className="btn btn-warning"
                    onClick={() => updateApplicationStatus(selectedApplication.id, 'under_review')}
                    disabled={updatingApplicationId === selectedApplication.id}
                  >
                    {updatingApplicationId === selectedApplication.id ? '⏳' : '🔍'} Examiner
                  </button>
                )}
                
                {selectedApplication.status === 'under_review' && (
                  <>
                    <button 
                      className="btn btn-success"
                      onClick={() => {
                        const confirmApprove = window.confirm(`Approuver cette demande pour ${parseFloat(selectedApplication.amount_requested).toLocaleString()} ?\n\nL'étudiant sera notifié.`);
                        if (confirmApprove) {
                          updateApplicationStatus(selectedApplication.id, 'approved', 'Demande approuvée après examen détaillé');
                        }
                      }}
                      disabled={updatingApplicationId === selectedApplication.id}
                    >
                      {updatingApplicationId === selectedApplication.id ? '⏳' : '✅'} Approuver
                    </button>
                    <button 
                      className="btn btn-info"
                      onClick={() => {
                        const notes = prompt('Notes pour la demande d\'informations supplémentaires:');
                        if (notes) updateApplicationStatus(selectedApplication.id, 'needs_info', notes);
                      }}
                      disabled={updatingApplicationId === selectedApplication.id}
                    >
                      {updatingApplicationId === selectedApplication.id ? '⏳' : 'ℹ️'} Demander infos
                    </button>
                    <button 
                      className="btn btn-danger"
                      onClick={() => {
                        const confirmReject = window.confirm('Rejeter cette demande ?\n\nL\'étudiant sera notifié.');
                        if (confirmReject) {
                          const notes = prompt('Raison du rejet:');
                          if (notes !== null) {
                            updateApplicationStatus(selectedApplication.id, 'rejected', notes);
                          }
                        }
                      }}
                      disabled={updatingApplicationId === selectedApplication.id}
                    >
                      {updatingApplicationId === selectedApplication.id ? '⏳' : '❌'} Rejeter
                    </button>
                  </>
                )}

                {(selectedApplication.status === 'approved' || selectedApplication.status === 'rejected') && (
                  <button 
                    className="btn btn-warning"
                    onClick={() => {
                      const confirmReopen = window.confirm('Rouvrir cette demande pour réexamen ?');
                      if (confirmReopen) {
                        updateApplicationStatus(selectedApplication.id, 'under_review', 'Réouverture pour réexamen');
                      }
                    }}
                    disabled={updatingApplicationId === selectedApplication.id}
                  >
                    {updatingApplicationId === selectedApplication.id ? '⏳' : '🔄'} Réexaminer
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  export default AdminApplications;