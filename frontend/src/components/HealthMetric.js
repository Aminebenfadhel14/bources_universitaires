// src/components/HealthMetric.js - COMPOSANT SIMPLIFIÉ
import React from 'react';
import './HealthMetric.css';

const HealthMetric = ({ label, value, color = 'primary', size = 'medium' }) => {
  const getColorClass = () => {
    const colors = {
      primary: 'health-primary',
      success: 'health-success',
      warning: 'health-warning',
      danger: 'health-danger',
      info: 'health-info'
    };
    return colors[color] || colors.primary;
  };

  return (
    <div className={`health-metric ${getColorClass()} size-${size}`}>
      <div className="metric-content">
        <div className="metric-value-circle">
          {value}%
        </div>
        <div className="metric-label">{label}</div>
      </div>
      <div className="metric-progress">
        <div 
          className="progress-fill"
          style={{ width: `${value}%` }}
        ></div>
      </div>
    </div>
  );
};

export default HealthMetric;