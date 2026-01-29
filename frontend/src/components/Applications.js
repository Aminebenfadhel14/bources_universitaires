// src/components/Applications.js
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import './Applications.css';
import Chatbot from "./Chatbot";
import "./DemandeBourse.css"

const Applications = () => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    total_amount: 0,
    approved_amount: 0
  });
  const [lastUpdate, setLastUpdate] = useState(null);
  const [studentId] = useState(2);
  const navigate = useNavigate();

  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  const SCHOLARSHIP_TYPES = [
    { value: 'merit', label: 'Bourse au Mérite', icon: '⭐' },
    { value: 'social', label: 'Bourse Sociale', icon: '🤝' },
    { value: 'excellence', label: 'Bourse d\'Excellence', icon: '🏆' },
    { value: 'sport', label: 'Bourse Sportive', icon: '⚽' },
    { value: 'international', label: 'Bourse Internationale', icon: '🌍' },
    { value: 'research', label: 'Bourse de Recherche', icon: '🔬' }
  ];

  const STATUS_CONFIG = {
    draft: { label: 'Brouillon', color: '#6c757d', icon: '📝' },
    submitted: { label: 'Soumise', color: '#0dcaf0', icon: '📤' },
    under_review: { label: 'En examen', color: '#ffc107', icon: '🔍' },
    approved: { label: 'Approuvée', color: '#198754', icon: '✅' },
    rejected: { label: 'Rejetée', color: '#dc3545', icon: '❌' },
    needs_info: { label: 'Infos requises', color: '#0d6efd', icon: 'ℹ️' }
  };

  const getTimeAgo = (dateString) => {
    if (!dateString) return 'Non soumis';
    const date = new Date(dateString);
    const diffDays = Math.floor((new Date() - date) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "Aujourd'hui";
    if (diffDays === 1) return 'Il y a 1 j';
    if (diffDays < 7) return `Il y a ${diffDays} j`;
    if (diffDays < 30) return `Il y a ${Math.floor(diffDays / 7)} sem`;
    return date.toLocaleDateString();
  };

  // --- Load applications and deduplicate ---
  const loadStudentApplications = async () => {
    try {
      setLoading(true);
      const response = await api.get('/users/applications/');
      const apps = response.data || [];

      // Normalize status
      const normalized = apps.map(app => ({
        ...app,
        submitted_at: app.submitted_at || app.created_at
      }));

      // Format for display
      const formatted = normalized.map(app => ({
        ...app,
        time_ago: getTimeAgo(app.submitted_at),
        scholarship_type_display:
          SCHOLARSHIP_TYPES.find(type => type.value === app.scholarship_type)?.label || app.scholarship_type
      }));

      // Deduplicate by title + scholarship_type
      const dedupedMap = new Map();
      formatted.forEach(app => {
        const key = `${app.title}-${app.scholarship_type}`; // unique per scholarship
        const existing = dedupedMap.get(key);

        if (!existing) {
          dedupedMap.set(key, app);
        } else {
          // Prioritize approved > under_review > submitted > draft
          const priority = ['approved', 'under_review', 'submitted', 'draft'];
          if (priority.indexOf(app.status) < priority.indexOf(existing.status)) {
            dedupedMap.set(key, app);
          }
        }
      });

      const uniqueApps = Array.from(dedupedMap.values());
      setApplications(uniqueApps);
      calculateStats(uniqueApps);
      setLastUpdate(new Date().toLocaleString());
    } catch (error) {
      console.error('Erreur chargement applications:', error);
      setApplications([]);
      calculateStats([]);
    } finally {
      setLoading(false);
    }
  };

  const updateApplicationStatus = (id, newStatus, finalAmount = null) => {
    const updatedApps = applications.map(app => {
      if (app.id === id) {
        return {
          ...app,
          status: newStatus,
          final_amount: finalAmount !== null ? finalAmount : app.final_amount,
          last_updated: new Date().toISOString()
        };
      }
      return app;
    });
    setApplications(updatedApps);
    calculateStats(updatedApps);
  };

  const calculateStats = (apps) => {
    const exactStats = {
      total: apps.length,
      pending: apps.filter(app => app.status === 'submitted' || app.status === 'under_review').length,
      approved: apps.filter(app => app.status === 'approved').length,
      total_amount: apps.reduce((sum, app) => sum + parseFloat(app.amount_requested || 0), 0),
      approved_amount: apps.reduce((sum, app) => sum + parseFloat(app.final_amount || 0), 0)
    };
    setStats(exactStats);
  };

  const handleDeleteApplication = async (id) => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette demande ?')) return;
    try {
      await api.delete(`/users/applications/${id}/`);
      const updated = applications.filter(app => app.id !== id);
      setApplications(updated);
      calculateStats(updated);
      alert('✅ Demande supprimée avec succès!');
    } catch (error) {
      console.error('Erreur suppression:', error);
      alert('Erreur lors de la suppression');
    }
  };

  useEffect(() => {
    loadStudentApplications();
  }, []);

  const StatCard = ({ title, value, color, icon, subtitle }) => (
    <div className="application-stat-card" style={{ borderLeftColor: color }}>
      <div className="stat-header">
        <span className="stat-icon">{icon}</span>
        <span className="stat-value">{value}</span>
      </div>
      <div className="stat-title">{title}</div>
      {subtitle && <div className="stat-subtitle">{subtitle}</div>}
    </div>
  );

  const ApplicationCard = ({ application }) => (
    <div className={`application-card ${application.status === 'approved' ? 'approved-card' : ''}`}>
      <div className="application-header">
        <div className="application-title-section">
          <h3>{application.title}</h3>
          <span className="application-type">
            {SCHOLARSHIP_TYPES.find(type => type.value === application.scholarship_type)?.icon || '📄'}
            {application.scholarship_type_display}
          </span>
        </div>
        <div 
          className="status-badge"
          style={{ backgroundColor: STATUS_CONFIG[application.status]?.color || '#6c757d' }}
        >
          {STATUS_CONFIG[application.status]?.icon || '📝'} {STATUS_CONFIG[application.status]?.label || application.status}
        </div>
      </div>

      <div className="application-content">
        <p>{application.description}</p>
        <div className="application-details">
          <div>
            <strong>Montant demandé:</strong> {parseFloat(application.amount_requested || 0).toLocaleString()} TND
          </div>
          {application.final_amount > 0 && (
            <div>
              <strong>Montant accordé:</strong> <span className={application.status === 'approved' ? 'success' : 'rejected'}>
                {parseFloat(application.final_amount).toLocaleString()} TND
              </span>
            </div>
          )}
          <div>
            <strong>Soumis le:</strong> {application.submitted_at ? new Date(application.submitted_at).toLocaleDateString() : 'Non soumis'}
          </div>
        </div>
      </div>

      <div className="application-footer">
        <span>{application.time_ago}</span>
        {application.last_updated && <span>Mise à jour: {getTimeAgo(application.last_updated)}</span>}
      </div>
    </div>
  );

  if (loading) return <p>Chargement...</p>;

  return (
    <div className="applications-container">
      <h1 className="page-title">📝 Mes Demandes de Bourse</h1>
      <div className="applications-stats">
        <StatCard title="Total" value={stats.total} color="#0d6efd" icon="📋" />
        <StatCard title="En attente" value={stats.pending} color="#ffc107" icon="⏳" />
        <StatCard title="Approuvées" value={stats.approved} color="#198754" icon="✅" subtitle={`${stats.approved_amount.toLocaleString()} TND`} />
        <StatCard title="Montant total demandé" value={`${stats.total_amount.toLocaleString()} `} color="#6f42c1" icon="💰" />
      </div>

      <div className="applications-list">
        {applications.length === 0 ? <p>Aucune demande</p> : applications.map(app => <ApplicationCard key={app.id} application={app} />)}
      </div>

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

export default Applications;
