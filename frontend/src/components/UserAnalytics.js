// src/components/UserAnalytics.js - COMPOSANT SIMPLIFIÉ
import React from 'react';
import './UserAnalytics.css';

const UserAnalytics = ({ user, stats }) => {
  return (
    <div className="user-analytics">
      <h2>📈 Analytics Détaillés</h2>
      
      <div className="analytics-grid">
        <div className="analytics-card">
          <h3>Performance des Demandes</h3>
          <div className="analytics-content">
            <p>Statistiques avancées des performances</p>
            {/* Graphique des performances */}
          </div>
        </div>
        
        <div className="analytics-card">
          <h3>Répartition des Bourses</h3>
          <div className="analytics-content">
            <p>Répartition par type de bourse</p>
            {/* Graphique circulaire */}
          </div>
        </div>
        
        <div className="analytics-card">
          <h3>Évolution Temporelle</h3>
          <div className="analytics-content">
            <p>Évolution dans le temps</p>
            {/* Graphique linéaire */}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserAnalytics;