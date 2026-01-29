import React, { useState, useEffect, useMemo } from 'react';
import api from '../api';
import './EligibilityRules.css';

const EligibilityRules = ({ user }) => {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  // Form state
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    rule_type: 'academic',
    criteria: {},
    is_active: true
  });

  useEffect(() => {
    fetchRules();
  }, []);

  // Effacer les messages après un délai
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  const fetchRules = async () => {
    try {
      setLoading(true);
      const response = await api.get('/users/eligibility-rules/');
      setRules(response.data);
    } catch (error) {
      setError('Erreur lors du chargement des règles');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      if (editingRule) {
        // Modification
        await api.put(`/users/eligibility-rules/${editingRule.id}/`, formData);
        setSuccess('Règle modifiée avec succès !');
      } else {
        // Création
        await api.post('/users/eligibility-rules/create/', formData);
        setSuccess('Règle créée avec succès !');
      }
      
      setShowForm(false);
      setEditingRule(null);
      setFormData({
        title: '',
        description: '',
        rule_type: 'academic',
        criteria: {},
        is_active: true
      });
      fetchRules();
    } catch (error) {
      setError(error.response?.data?.error || 'Erreur lors de la sauvegarde');
    }
  };

  const handleEdit = (rule) => {
    setEditingRule(rule);
    setFormData({
      title: rule.title,
      description: rule.description,
      rule_type: rule.rule_type,
      criteria: rule.criteria,
      is_active: rule.is_active
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (ruleId) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer cette règle ? Cette action est irréversible.')) {
      try {
        await api.delete(`/users/eligibility-rules/${ruleId}/`);
        setSuccess('Règle supprimée avec succès !');
        fetchRules();
      } catch (error) {
        setError('Erreur lors de la suppression');
      }
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingRule(null);
    setFormData({
      title: '',
      description: '',
      rule_type: 'academic',
      criteria: {},
      is_active: true
    });
  };

  const ruleTypeIcons = {
    academic: '🎓',
    financial: '💰',
    administrative: '📋',
    age: '🎂',
    residency: '🏠',
    academic_progress: '📈'
  };

  const ruleTypeLabels = {
    academic: 'Académique',
    financial: 'Financière',
    administrative: 'Administrative',
    age: 'Âge',
    residency: 'Résidence',
    academic_progress: 'Progression'
  };

  // Filtrage et recherche
  const filteredRules = useMemo(() => {
    return rules.filter(rule => {
      const matchesSearch = rule.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          rule.description.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesFilter = activeFilter === 'all' || 
                           rule.rule_type === activeFilter ||
                           (activeFilter === 'active' && rule.is_active) ||
                           (activeFilter === 'inactive' && !rule.is_active);
      
      return matchesSearch && matchesFilter;
    });
  }, [rules, searchTerm, activeFilter]);

  // Statistiques
  const stats = useMemo(() => {
    const total = rules.length;
    const active = rules.filter(rule => rule.is_active).length;
    const academic = rules.filter(rule => rule.rule_type === 'academic').length;
    const financial = rules.filter(rule => rule.rule_type === 'financial').length;
    const administrative = rules.filter(rule => rule.rule_type === 'administrative').length;

    return { total, active, academic, financial, administrative };
  }, [rules]);

  if (loading) {
    return (
      <div className="rules-loading-premium">
        <div className="loading-spinner-premium"></div>
        <p>Chargement des règles d'éligibilité...</p>
      </div>
    );
  }

  return (
    <div className="eligibility-rules">
      {/* Header Premium */}
      <div className="rules-header-premium">
        <div className="header-content-premium">
          <h1>📋 Règles d'Éligibilité</h1>
          <p className="header-subtitle-premium">
            Gestion des critères d'éligibilité aux bourses et aides financières
          </p>
        </div>
        
        {user?.user_type === 'admin' && !showForm && (
          <button 
            className="btn-add-rule-premium"
            onClick={() => setShowForm(true)}
          >
            <span>➕</span>
            Nouvelle Règle
          </button>
        )}
      </div>

      {/* Messages */}
      {error && (
        <div className="rules-error-premium fade-in">
          <div className="error-icon">⚠️</div>
          <div className="error-message">{error}</div>
        </div>
      )}

      {success && (
        <div className="rules-success-premium fade-in">
          <div className="success-icon">✅</div>
          <div className="success-message">{success}</div>
        </div>
      )}

      {/* Statistiques */}
      <div className="rules-stats-premium">
        <div className="stat-card-premium">
          <div className="stat-value-premium">{stats.total}</div>
          <div className="stat-label-premium">Total Règles</div>
        </div>
        <div className="stat-card-premium">
          <div className="stat-value-premium">{stats.active}</div>
          <div className="stat-label-premium">Règles Actives</div>
        </div>
        <div className="stat-card-premium">
          <div className="stat-value-premium">{stats.academic}</div>
          <div className="stat-label-premium">Académiques</div>
        </div>
        <div className="stat-card-premium">
          <div className="stat-value-premium">{stats.financial}</div>
          <div className="stat-label-premium">Financières</div>
        </div>
      </div>

      {/* Filtres et Recherche */}
      <div className="rules-filters-premium">
        <div className="search-filter-premium">
          <input
            type="text"
            placeholder="Rechercher une règle..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <span className="search-icon-premium">🔍</span>
        </div>
        
        <div className="type-filter-premium">
          <button 
            className={`filter-btn-premium ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            Toutes
          </button>
          <button 
            className={`filter-btn-premium ${activeFilter === 'academic' ? 'active' : ''}`}
            onClick={() => setActiveFilter('academic')}
          >
            Académiques
          </button>
          <button 
            className={`filter-btn-premium ${activeFilter === 'financial' ? 'active' : ''}`}
            onClick={() => setActiveFilter('financial')}
          >
            Financières
          </button>
          <button 
            className={`filter-btn-premium ${activeFilter === 'active' ? 'active' : ''}`}
            onClick={() => setActiveFilter('active')}
          >
            Actives
          </button>
        </div>
      </div>

      {/* Formulaire (Admin seulement) */}
      {user?.user_type === 'admin' && showForm && (
        <div className="rule-form-section-premium slide-in">
          <h2>
            {editingRule ? '✏️ Modifier la Règle' : '➕ Nouvelle Règle d\'Éligibilité'}
          </h2>
          <form onSubmit={handleSubmit} className="rule-form-premium">
            <div className="form-group-premium">
              <label>Titre de la Règle *</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({...formData, title: e.target.value})}
                placeholder="Ex: Critère de moyenne minimale"
                required
              />
            </div>

            <div className="form-group-premium">
              <label>Description Détaillée *</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({...formData, description: e.target.value})}
                placeholder="Décrivez en détail les conditions d'éligibilité..."
                rows="4"
                required
              />
            </div>

            <div className="form-row-premium">
              <div className="form-group-premium">
                <label>Type de Règle</label>
                <select
                  value={formData.rule_type}
                  onChange={(e) => setFormData({...formData, rule_type: e.target.value})}
                >
                  <option value="academic">🎓 Académique</option>
                  <option value="financial">💰 Financière</option>
                  <option value="administrative">📋 Administrative</option>
                  <option value="age">🎂 Âge</option>
                  <option value="residency">🏠 Résidence</option>
                  <option value="academic_progress">📈 Progression</option>
                </select>
              </div>

              <div className="form-group-premium">
                <label>Configuration</label>
                <div className="checkbox-group-premium">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({...formData, is_active: e.target.checked})}
                    id="is_active"
                  />
                  <label htmlFor="is_active">Règle Active</label>
                </div>
              </div>
            </div>

            <div className="form-actions-premium">
              <button type="submit" className="btn-primary-premium">
                <span>{editingRule ? '💾' : '➕'}</span>
                {editingRule ? 'Modifier la Règle' : 'Créer la Règle'}
              </button>
              <button 
                type="button" 
                className="btn-secondary-premium"
                onClick={handleCancel}
              >
                <span>❌</span>
                Annuler
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Liste des règles */}
      <div className="rules-grid-premium">
        {filteredRules.length === 0 ? (
          <div className="no-rules-premium">
            <div className="no-rules-icon-premium">📝</div>
            <h3>Aucune règle trouvée</h3>
            <p>
              {searchTerm || activeFilter !== 'all' 
                ? 'Aucune règle ne correspond à vos critères de recherche.'
                : 'Commencez par créer votre première règle d\'éligibilité.'}
            </p>
            {user?.user_type === 'admin' && !showForm && (
              <button 
                className="btn-add-rule-premium"
                onClick={() => setShowForm(true)}
                style={{ marginTop: '1.5rem' }}
              >
                <span>➕</span>
                Créer une Règle
              </button>
            )}
          </div>
        ) : (
          filteredRules.map((rule) => (
            <div 
              key={rule.id} 
              className={`rule-card-premium ${rule.is_active ? 'active' : 'inactive'} fade-in`}
            >
              <div className="rule-header-premium">
                <div className="rule-type-premium">
                  <span className="rule-icon-premium">{ruleTypeIcons[rule.rule_type]}</span>
                  <span className="rule-type-label-premium">
                    {ruleTypeLabels[rule.rule_type]}
                  </span>
                </div>
                <div className="rule-status">
                  <span className={`status-badge-premium ${rule.is_active ? 'active' : 'inactive'}`}>
                    {rule.is_active ? '✅ Active' : '❌ Inactive'}
                  </span>
                </div>
              </div>

              <div className="rule-content-premium">
                <h3>{rule.title}</h3>
                <p className="rule-description-premium">{rule.description}</p>
                
                <div className="rule-meta-premium">
                  <div className="meta-item-premium">
                    <span className="meta-label-premium">Créée par:</span>
                    <span className="meta-value-premium">{rule.created_by_name || 'Administrateur'}</span>
                  </div>
                  <div className="meta-item-premium">
                    <span className="meta-label-premium">Dernière modification:</span>
                    <span className="meta-value-premium">
                      {new Date(rule.updated_at || rule.created_at).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric'
                      })}
                    </span>
                  </div>
                  {rule.criteria && Object.keys(rule.criteria).length > 0 && (
                    <div className="meta-item-premium">
                      <span className="meta-label-premium">Critères:</span>
                      <span className="meta-value-premium">
                        {Object.keys(rule.criteria).length} paramètre(s)
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions Admin */}
              {user?.user_type === 'admin' && (
                <div className="rule-actions-premium">
                  <button 
                    className="btn-action-premium edit"
                    onClick={() => handleEdit(rule)}
                  >
                    <span>✏️</span>
                    Modifier
                  </button>
                  <button 
                    className="btn-action-premium delete"
                    onClick={() => handleDelete(rule.id)}
                  >
                    <span>🗑️</span>
                    Supprimer
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default EligibilityRules;