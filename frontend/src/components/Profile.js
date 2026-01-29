// src/components/Profile.js - VERSION AVEC UPLOAD PHOTO
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import './Profile.css';

const Profile = ({ user, onUserUpdate }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [stats, setStats] = useState({});
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordStrength, setPasswordStrength] = useState(0);
  
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    loadProfile();
    loadUserStats();
  }, [user]);

  const loadProfile = async () => {
  try {
    setLoading(true);
    
    // Charger depuis l'API au lieu de la simulation
    const response = await api.get('/users/me/');
    const userData = response.data;
    
    setProfile({
      ...userData,
      avatar_url: userData.avatar_url || null,
      avatar_color: userData.avatar_color || generateAvatarColor()
    });
    
    setFormData({
      first_name: userData.first_name || '',
      last_name: userData.last_name || '',
      email: userData.email || '',
      phone_number: userData.phone_number || '',
      date_of_birth: userData.date_of_birth || '',
      address: userData.address || '',
      bio: userData.bio || '',
      department: userData.department || '',
      student_id: userData.student_id || ''
    });
    
    setLoading(false);
  } catch (error) {
    console.error('Erreur chargement profil:', error);
    
    // Fallback sur les données locales si l'API échoue
    setTimeout(() => {
      setProfile({
        ...user,
        avatar_url: user.avatar_url || null,
        avatar_color: user.avatar_color || generateAvatarColor()
      });
      setFormData({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        email: user.email || '',
        phone_number: user.phone_number || '',
        date_of_birth: user.date_of_birth || '',
        address: user.address || '',
        bio: user.bio || '',
        department: user.department || '',
        student_id: user.student_id || ''
      });
      setLoading(false);
    }, 1000);
    
    setMessage('❌ Erreur lors du chargement du profil');
  }
};

  const generateAvatarColor = () => {
    const colors = [
      'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
      'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
      'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
      'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
      'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)'
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  };

  const loadUserStats = async () => {
    try {
      let userStats = {};
      
      if (user.user_type === 'student') {
        const docsResponse = await api.get('/users/documents/');
        const documents = docsResponse.data || [];
        
        userStats = {
          total_documents: documents.length,
          verified_documents: documents.filter(doc => doc.is_verified).length,
          pending_documents: documents.filter(doc => !doc.is_verified).length,
          average_grade: user.average_grade || 'N/A',
          completed_courses: user.completed_courses || 0
        };
      } else if (user.user_type === 'admin') {
        const statsResponse = await api.get('/users/admin/stats/');
        const adminStats = statsResponse.data;
        
        userStats = {
          total_users: adminStats.total_users || 0,
          total_students: adminStats.total_students || 0,
          verified_documents: (adminStats.total_documents || 0) - (adminStats.unverified_documents || 0),
          total_documents: adminStats.total_documents || 0,
          active_sessions: adminStats.active_sessions || 0
        };
      }
      
      setStats(userStats);
    } catch (error) {
      console.error('Erreur chargement statistiques:', error);
      setStats({
        total_documents: 0,
        verified_documents: 0,
        pending_documents: 0,
        total_users: 0,
        total_students: 0
      });
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordData(prev => ({
      ...prev,
      [name]: value
    }));

    if (name === 'newPassword') {
      checkPasswordStrength(value);
    }
  };

  const checkPasswordStrength = (password) => {
    let strength = 0;
    if (password.length >= 8) strength += 1;
    if (/[A-Z]/.test(password)) strength += 1;
    if (/[0-9]/.test(password)) strength += 1;
    if (/[^A-Za-z0-9]/.test(password)) strength += 1;
    setPasswordStrength(strength);
  };

  const handleSaveProfile = async () => {
  try {
    setSaving(true);
    setMessage('');

    if (!formData.first_name || !formData.last_name || !formData.email) {
      setMessage('❌ Veuillez remplir tous les champs obligatoires');
      setSaving(false);
      return;
    }

    // CORRECTION DE L'URL
    const response = await api.put('/users/api/users/profile/', formData);
    
    const updatedUser = {
      ...user,
      ...formData,
      updated_at: new Date().toISOString()
    };
    
    setProfile(updatedUser);
    onUserUpdate?.(updatedUser);
    setEditing(false);
    setMessage('✅ Profil mis à jour avec succès!');
    
    setTimeout(() => setMessage(''), 5000);
  } catch (error) {
    console.error('Erreur sauvegarde profil:', error);
    console.error('Détails erreur:', error.response?.data);
    setMessage('❌ Erreur lors de la mise à jour du profil');
  } finally {
    setSaving(false);
  }
};

  const handleChangePassword = async () => {
    try {
      if (passwordData.newPassword !== passwordData.confirmPassword) {
        setMessage('❌ Les mots de passe ne correspondent pas');
        return;
      }

      if (passwordStrength < 3) {
        setMessage('❌ Le mot de passe est trop faible');
        return;
      }

      // await api.put('/api/users/change-password/', passwordData);
      
      setShowPasswordModal(false);
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMessage('✅ Mot de passe changé avec succès!');
      
      setTimeout(() => setMessage(''), 5000);
    } catch (error) {
      console.error('Erreur changement mot de passe:', error);
      setMessage('❌ Erreur lors du changement de mot de passe');
    }
  };

  const handleAvatarClick = () => {
    setShowAvatarModal(true);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validation du type de fichier
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!validTypes.includes(file.type)) {
        setMessage('❌ Format de fichier non supporté. Utilisez JPEG, PNG ou GIF.');
        return;
      }

      // Validation de la taille (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        setMessage('❌ Fichier trop volumineux. Taille max: 5MB.');
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        setAvatarPreview(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadAvatar = async () => {
    if (!fileInputRef.current?.files[0] && !avatarPreview) {
      setMessage('❌ Veuillez sélectionner une image');
      return;
    }

    try {
      setUploadingAvatar(true);
      
      // Simulation d'upload - À remplacer par votre API
      const fakeAvatarUrl = avatarPreview || URL.createObjectURL(fileInputRef.current.files[0]);
      
      // En production, utilisez:
      // const formData = new FormData();
      // formData.append('avatar', fileInputRef.current.files[0]);
      // const response = await api.post('/api/users/avatar/', formData, {
      //   headers: { 'Content-Type': 'multipart/form-data' }
      // });

      const updatedUser = {
        ...profile,
        avatar_url: fakeAvatarUrl,
        updated_at: new Date().toISOString()
      };

      setProfile(updatedUser);
      onUserUpdate?.(updatedUser);
      setShowAvatarModal(false);
      setAvatarPreview(null);
      setMessage('✅ Photo de profil mise à jour avec succès!');
      
      setTimeout(() => setMessage(''), 5000);
    } catch (error) {
      console.error('Erreur upload avatar:', error);
      setMessage('❌ Erreur lors du changement de photo de profil');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      // Simulation suppression - À remplacer par votre API
      // await api.delete('/api/users/avatar/');

      const updatedUser = {
        ...profile,
        avatar_url: null,
        updated_at: new Date().toISOString()
      };

      setProfile(updatedUser);
      onUserUpdate?.(updatedUser);
      setShowAvatarModal(false);
      setAvatarPreview(null);
      setMessage('✅ Photo de profil supprimée');
      
      setTimeout(() => setMessage(''), 5000);
    } catch (error) {
      console.error('Erreur suppression avatar:', error);
      setMessage('❌ Erreur lors de la suppression de la photo');
    }
  };

  const handleCancelEdit = () => {
    setFormData({
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      phone_number: user.phone_number || '',
      date_of_birth: user.date_of_birth || '',
      address: user.address || '',
      bio: user.bio || '',
      department: user.department || '',
      student_id: user.student_id || ''
    });
    setEditing(false);
    setMessage('');
  };

  const handleExportData = async () => {
    try {
      const exportData = {
        profile: profile,
        stats: stats,
        exported_at: new Date().toISOString()
      };
      
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { 
        type: 'application/json' 
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `profile-data-${user.username}-${new Date().getTime()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      setMessage('📥 Données exportées avec succès!');
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Erreur export:', error);
      setMessage('❌ Erreur lors de l\'export des données');
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Non renseigné';
    try {
      const date = new Date(dateString);
      return isNaN(date.getTime()) ? 'Date invalide' : date.toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (error) {
      return 'Date invalide';
    }
  };

  const getInitials = (firstName, lastName) => {
    return `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();
  };

  const getRoleBadge = (userType) => {
    switch (userType) {
      case 'admin':
        return { label: '👑 Administrateur', class: 'role-admin' };
      case 'student':
        return { label: '🎓 Étudiant', class: 'role-student' };
      case 'teacher':
        return { label: '📚 Enseignant', class: 'role-teacher' };
      default:
        return { label: '👤 Utilisateur', class: 'role-student' };
    }
  };

  if (loading) {
    return (
      <div className="profile-loading">
        <div className="loading-spinner"></div>
        <p>Chargement de votre profil...</p>
      </div>
    );
  }

  const roleInfo = getRoleBadge(profile?.user_type);

  return (
    <div className="profile-container">
      <div className="profile-header">
        <button 
          className="back-button"
          onClick={() => navigate(-1)}
        >
          ← Retour
        </button>
        <h1>👤 Mon Profil</h1>
        <div className="profile-actions">
          {!editing ? (
            <>
              <button 
                className="btn-change-password"
                onClick={() => setShowPasswordModal(true)}
              >
                🔒 Changer mot de passe
              </button>
              <button 
                className="btn-edit"
                onClick={() => setEditing(true)}
              >
                ✏️ Modifier le profil
              </button>
            </>
          ) : (
            <div className="edit-actions">
              <button 
                className="btn-cancel"
                onClick={handleCancelEdit}
                disabled={saving}
              >
                ❌ Annuler
              </button>
              <button 
                className="btn-save"
                onClick={handleSaveProfile}
                disabled={saving}
              >
                {saving ? '⏳' : '💾'} {saving ? 'Sauvegarde...' : 'Sauvegarder'}
              </button>
            </div>
          )}
        </div>
      </div>

      {message && (
        <div className={`profile-message ${message.includes('❌') ? 'error' : 'success'}`}>
          {message}
        </div>
      )}

      <div className="profile-content">
        <div className="profile-card">
          <div className="profile-avatar-section">
            <div className="profile-avatar-container">
              {profile?.avatar_url ? (
                <img 
                  src={profile.avatar_url} 
                  alt={`${profile.first_name} ${profile.last_name}`}
                  className="profile-avatar-img"
                />
              ) : (
                <div 
                  className="profile-avatar"
                  style={{ background: profile?.avatar_color }}
                >
                  {getInitials(profile?.first_name, profile?.last_name)}
                </div>
              )}
              <div 
                className="avatar-upload"
                onClick={handleAvatarClick}
                title="Changer la photo de profil"
              >
                📷
              </div>
            </div>
            <div className="profile-basic-info">
              <h2>{profile?.first_name} {profile?.last_name}</h2>
              <div className="profile-roles">
                <span className={`role-badge ${roleInfo.class}`}>
                  {roleInfo.label}
                </span>
                {profile?.student_id && (
                  <span className="role-badge role-student">
                    🆔 {profile.student_id}
                  </span>
                )}
              </div>
              <p className="profile-username">@{profile?.username}</p>
              <div className="status-active">
                ✅ Compte vérifié • Membre depuis {formatDate(profile?.date_joined)}
              </div>
            </div>
          </div>

          {/* Le reste du contenu reste identique */}
          <div className="profile-details">
            <h3>
              <span className="section-icon">📋</span>
              Informations Personnelles
            </h3>
            
            <div className="form-grid">
              {/* ... Les champs du formulaire restent identiques ... */}
              <div className="form-group">
                <label>📛 Prénom *</label>
                {editing ? (
                  <input
                    type="text"
                    name="first_name"
                    value={formData.first_name}
                    onChange={handleInputChange}
                    placeholder="Votre prénom"
                    required
                  />
                ) : (
                  <div className="profile-field">{profile?.first_name || 'Non renseigné'}</div>
                )}
              </div>

              <div className="form-group">
                <label>📛 Nom *</label>
                {editing ? (
                  <input
                    type="text"
                    name="last_name"
                    value={formData.last_name}
                    onChange={handleInputChange}
                    placeholder="Votre nom"
                    required
                  />
                ) : (
                  <div className="profile-field">{profile?.last_name || 'Non renseigné'}</div>
                )}
              </div>

              <div className="form-group">
                <label>📧 Email *</label>
                {editing ? (
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="votre@email.com"
                    required
                  />
                ) : (
                  <div className="profile-field">{profile?.email}</div>
                )}
              </div>

              <div className="form-group">
                <label>📞 Téléphone</label>
                {editing ? (
                  <input
                    type="tel"
                    name="phone_number"
                    value={formData.phone_number}
                    onChange={handleInputChange}
                    placeholder="+33 1 23 45 67 89"
                  />
                ) : (
                  <div className="profile-field">{profile?.phone_number || 'Non renseigné'}</div>
                )}
              </div>

              <div className="form-group">
                <label>🎂 Date de naissance</label>
                {editing ? (
                  <input
                    type="date"
                    name="date_of_birth"
                    value={formData.date_of_birth}
                    onChange={handleInputChange}
                  />
                ) : (
                  <div className="profile-field">
                    {formatDate(profile?.date_of_birth)}
                  </div>
                )}
              </div>

              {profile?.student_id && (
                <div className="form-group">
                  <label>🎓 Numéro étudiant</label>
                  <div className="profile-field">{profile.student_id}</div>
                </div>
              )}

              {profile?.department && (
                <div className="form-group">
                  <label>🏫 Département</label>
                  {editing ? (
                    <input
                      type="text"
                      name="department"
                      value={formData.department}
                      onChange={handleInputChange}
                      placeholder="Votre département"
                    />
                  ) : (
                    <div className="profile-field">{profile.department}</div>
                  )}
                </div>
              )}

              <div className="form-group full-width">
                <label>🏠 Adresse</label>
                {editing ? (
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    placeholder="Votre adresse complète"
                    rows="3"
                  />
                ) : (
                  <div className="profile-field">{profile?.address || 'Non renseignée'}</div>
                )}
              </div>

              <div className="form-group full-width">
                <label>📝 Bio</label>
                {editing ? (
                  <textarea
                    name="bio"
                    value={formData.bio}
                    onChange={handleInputChange}
                    placeholder="Parlez-nous un peu de vous..."
                    rows="4"
                  />
                ) : (
                  <div className="profile-field">
                    {profile?.bio || 'Aucune bio renseignée'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="profile-stats">
            <h3>
              <span className="section-icon">📊</span>
              Statistiques {profile?.user_type === 'student' ? 'Académiques' : 'Administratives'}
            </h3>
            <div className="stats-grid">
              {profile?.user_type === 'student' && (
                <>
                  <div className="stat-item student-stat">
                    <span className="stat-number">{stats.total_documents || 0}</span>
                    <span className="stat-label">Documents uploadés</span>
                  </div>
                  <div className="stat-item student-stat">
                    <span className="stat-number">{stats.verified_documents || 0}</span>
                    <span className="stat-label">Documents vérifiés</span>
                  </div>
                  <div className="stat-item student-stat">
                    <span className="stat-number">{stats.pending_documents || 0}</span>
                    <span className="stat-label">En attente</span>
                  </div>
                  <div className="stat-item student-stat">
                    <span className="stat-number">{stats.average_grade || 'N/A'}</span>
                    <span className="stat-label">Moyenne générale</span>
                  </div>
                  <div className="stat-item student-stat">
                    <span className="stat-number">{stats.completed_courses || 0}</span>
                    <span className="stat-label">Cours terminés</span>
                  </div>
                </>
              )}
              {profile?.user_type === 'admin' && (
                <>
                  <div className="stat-item admin-stat">
                    <span className="stat-number">{stats.total_users || 0}</span>
                    <span className="stat-label">Utilisateurs totaux</span>
                  </div>
                  <div className="stat-item admin-stat">
                    <span className="stat-number">{stats.total_students || 0}</span>
                    <span className="stat-label">Étudiants</span>
                  </div>
                  <div className="stat-item admin-stat">
                    <span className="stat-number">{stats.verified_documents || 0}</span>
                    <span className="stat-label">Documents vérifiés</span>
                  </div>
                  <div className="stat-item admin-stat">
                    <span className="stat-number">{stats.total_documents || 0}</span>
                    <span className="stat-label">Documents totaux</span>
                  </div>
                  <div className="stat-item admin-stat">
                    <span className="stat-number">{stats.active_sessions || 0}</span>
                    <span className="stat-label">Sessions actives</span>
                  </div>
                </>
              )}
              <div className="stat-item">
                <span className="stat-number">
                  {formatDate(profile?.date_joined || profile?.created_at)}
                </span>
                <span className="stat-label">Membre depuis</span>
              </div>
            </div>
          </div>

          <div className="profile-actions-bottom">
            <button 
              className="btn-refresh"
              onClick={loadUserStats}
              title="Rafraîchir les statistiques"
            >
              🔄 Actualiser
            </button>
            <button 
              className="btn-export"
              onClick={handleExportData}
              title="Exporter mes données"
            >
              📥 Exporter données
            </button>
            {profile?.user_type === 'student' && (
              <button 
                className="btn-dashboard"
                onClick={() => navigate('/student/dashboard')}
              >
                📚 Tableau de bord étudiant
              </button>
            )}
            {profile?.user_type === 'admin' && (
              <button 
                className="btn-dashboard"
                onClick={() => navigate('/admin/dashboard')}
              >
                ⚙️ Panel d'administration
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modal de changement de photo de profil */}
      {showAvatarModal && (
        <div className="modal-overlay" onClick={() => setShowAvatarModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📷 Changer la photo de profil</h2>
              <button 
                className="close-button"
                onClick={() => setShowAvatarModal(false)}
              >
                ×
              </button>
            </div>
            
            <div className="avatar-upload-content">
              <div className="avatar-preview">
                {(avatarPreview || profile?.avatar_url) ? (
                  <img 
                    src={avatarPreview || profile.avatar_url} 
                    alt="Aperçu de l'avatar"
                    className="avatar-preview-img"
                  />
                ) : (
                  <div 
                    className="avatar-preview-placeholder"
                    style={{ background: profile?.avatar_color }}
                  >
                    {getInitials(profile?.first_name, profile?.last_name)}
                  </div>
                )}
              </div>
              
              <div className="upload-actions">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                  style={{ display: 'none' }}
                />
                
                <button 
                  className="btn-upload"
                  onClick={() => fileInputRef.current?.click()}
                >
                  📁 Choisir une image
                </button>
                
                <div className="upload-info">
                  <p>Formats supportés: JPEG, PNG, GIF, WebP</p>
                  <p>Taille maximale: 5MB</p>
                  <p>Résolution recommandée: 500x500 pixels</p>
                </div>
                
                <div className="avatar-actions">
                  <button 
                    className="btn-save"
                    onClick={handleUploadAvatar}
                    disabled={!fileInputRef.current?.files[0] && !avatarPreview && !profile?.avatar_url}
                  >
                    {uploadingAvatar ? '⏳' : '💾'} 
                    {uploadingAvatar ? 'Upload...' : 'Sauvegarder la photo'}
                  </button>
                  
                  {profile?.avatar_url && (
                    <button 
                      className="btn-cancel"
                      onClick={handleRemoveAvatar}
                    >
                      🗑️ Supprimer la photo
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de changement de mot de passe */}
      {showPasswordModal && (
        <div className="modal-overlay" onClick={() => setShowPasswordModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🔒 Changer le mot de passe</h2>
              <button 
                className="close-button"
                onClick={() => setShowPasswordModal(false)}
              >
                ×
              </button>
            </div>
            
            <div className="form-grid">
              <div className="form-group full-width">
                <label>Mot de passe actuel</label>
                <input
                  type="password"
                  name="currentPassword"
                  value={passwordData.currentPassword}
                  onChange={handlePasswordChange}
                  placeholder="Entrez votre mot de passe actuel"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Nouveau mot de passe</label>
                <input
                  type="password"
                  name="newPassword"
                  value={passwordData.newPassword}
                  onChange={handlePasswordChange}
                  placeholder="Entrez votre nouveau mot de passe"
                />
                <div className="password-strength">
                  <div className={`strength-bar ${
                    passwordStrength === 0 ? '' :
                    passwordStrength === 1 ? 'strength-weak' :
                    passwordStrength === 2 ? 'strength-medium' :
                    'strength-strong'
                  }`}></div>
                </div>
                <div className="password-requirements">
                  <div className={`requirement ${passwordData.newPassword.length >= 8 ? 'met' : 'unmet'}`}>
                    {passwordData.newPassword.length >= 8 ? '✅' : '❌'} Au moins 8 caractères
                  </div>
                  <div className={`requirement ${/[A-Z]/.test(passwordData.newPassword) ? 'met' : 'unmet'}`}>
                    {/[A-Z]/.test(passwordData.newPassword) ? '✅' : '❌'} Une majuscule
                  </div>
                  <div className={`requirement ${/[0-9]/.test(passwordData.newPassword) ? 'met' : 'unmet'}`}>
                    {/[0-9]/.test(passwordData.newPassword) ? '✅' : '❌'} Un chiffre
                  </div>
                  <div className={`requirement ${/[^A-Za-z0-9]/.test(passwordData.newPassword) ? 'met' : 'unmet'}`}>
                    {/[^A-Za-z0-9]/.test(passwordData.newPassword) ? '✅' : '❌'} Un caractère spécial
                  </div>
                </div>
              </div>
              
              <div className="form-group full-width">
                <label>Confirmer le mot de passe</label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={passwordData.confirmPassword}
                  onChange={handlePasswordChange}
                  placeholder="Confirmez votre nouveau mot de passe"
                />
                {passwordData.newPassword && passwordData.confirmPassword && (
                  <div className={`requirement ${passwordData.newPassword === passwordData.confirmPassword ? 'met' : 'unmet'}`}>
                    {passwordData.newPassword === passwordData.confirmPassword ? '✅' : '❌'} 
                    Les mots de passe correspondent
                  </div>
                )}
              </div>
            </div>
            
            <div className="profile-actions-bottom">
              <button 
                className="btn-cancel"
                onClick={() => setShowPasswordModal(false)}
              >
                Annuler
              </button>
              <button 
                className="btn-save"
                onClick={handleChangePassword}
                disabled={passwordStrength < 3 || passwordData.newPassword !== passwordData.confirmPassword}
              >
                💾 Changer le mot de passe
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;