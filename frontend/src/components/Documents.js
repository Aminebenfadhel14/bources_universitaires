// src/components/Documents.js - VERSION CORRIGÉE
import React, { useState, useEffect } from 'react';
import api from '../api';
import './Documents.css';

const Documents = ({ onValidated, initialDocuments = [] }) => {
  const [documents, setDocuments] = useState(initialDocuments || []);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [downloading, setDownloading] = useState({});
  const [viewing, setViewing] = useState({});

  const allowedTypes = ["identity", "academic", "financial", "residence", "photo_identity"];
  useEffect(() => {
    fetchDocuments();
  }, []);
  
  useEffect(() => {
    const onDocsUpdated = () => {
      fetchDocuments();
    };
    window.addEventListener('documentsUpdated', onDocsUpdated);
    return () => window.removeEventListener('documentsUpdated', onDocsUpdated);
  }, []);


  useEffect(() => {
    if (!initialDocuments || initialDocuments.length === 0) {
      setDocuments([]);
    }
  }, [initialDocuments]);
  // ✅ Fonction pour récupérer les documents avec gestion améliorée des statuts
  const fetchDocuments = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await api.get('/ocr/documents/');
      console.log('📄 Documents chargés avec détails:', response.data);
      
      // ✅ Log détaillé pour comprendre la structure des données
      response.data.forEach((doc, index) => {
        console.log(`Document ${index + 1}:`, {
          id: doc.id,
          type: doc.document_type,
          filename: doc.original_filename,
          is_verified: doc.is_verified,
          extracted_data: doc.extracted_data,
          verification_status: doc.verification_status || 'non spécifié'
        });
      });
      
      setDocuments(response.data);
    } catch (error) {
      console.error('❌ Erreur chargement documents:', error);
      if (error.response?.status === 403) {
        setError('Accès non autorisé. Vous devez être un étudiant pour gérer les documents.');
      } else {
        setError('Erreur lors du chargement des documents');
      }
    } finally {
      setLoading(false);
    }
  };

  // ✅ Fonction pour déterminer le statut d'un document
  const getDocumentStatus = (doc) => {
    // Si le document a un champ extraction_status ou verification_status spécifique
    if (doc.extraction_status) {
      switch(doc.extraction_status) {
        case 'pending': return { text: '⏳ En attente OCR', class: 'pending' };
        case 'processing': return { text: '🔄 OCR en cours', class: 'pending' };
        case 'completed': return { text: '✅ OCR terminé', class: 'verified' };
        case 'failed': return { text: '❌ OCR échoué', class: 'failed' };
        default: return { text: '⏳ En attente', class: 'pending' };
      }
    }
    
    // Logique pour is_verified
    if (doc.is_verified === true) {
      return { text: '✅ Vérifié', class: 'verified' };
    } else if (doc.is_verified === false) {
      return { text: '⏳ En attente', class: 'pending' }; // Changé de "Non vérifié" à "En attente"
    } else if (doc.is_verified === null) {
      return { text: '⏳ En attente', class: 'pending' };
    }
    
    // Par défaut
    return { text: '⏳ En attente', class: 'pending' };
  };

  // ✅ Fonction pour afficher les données extraites si disponibles
  const renderExtractedData = (doc) => {
    if (!doc.extracted_data) return null;
    
    const extracted = doc.extracted_data;
    let general_average = null;
    let ects_credits = null;
    
    if (extracted.data) {
      general_average = extracted.data.general_average;
      ects_credits = extracted.data.ects_credits;
    } else {
      general_average = extracted.general_average;
      ects_credits = extracted.ects_credits;
    }
    
    if (general_average || ects_credits) {
      return (
        <div className="extracted-data">
          <div className="detail-item">
            <span className="detail-label">Moyenne:</span>
            <span className="detail-value">{general_average || 'N/A'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">ECTS:</span>
            <span className="detail-value">{ects_credits || 'N/A'}</span>
          </div>
        </div>
      );
    }
    
    return null;
  };

  // FONCTION D'UPLOAD CORRIGÉE
  const handleFileUpload = async (event, documentType) => {
    const file = event.target.files[0];
    if (!file) return;

    console.log('📤 Début upload:', { documentType, filename: file.name, size: file.size });

    // Validation du fichier (images only for transcripts)
    const maxSize = 10 * 1024 * 1024; // 10MB
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.pdf']; // Ajout de PDF
    const fileExtension = '.' + file.name.split('.').pop().toLowerCase();

    if (file.size > maxSize) {
      setError('❌ La taille du fichier ne doit pas dépasser 10MB');
      event.target.value = '';
      return;
    }

    if (!allowedExtensions.includes(fileExtension)) {
      setError('❌ Type de fichier non autorisé. Formats acceptés: JPG, JPEG, PNG, PDF');
      event.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('document_type', documentType);

    setUploading(true);
    setError('');
    setSuccess('');

    try {
      console.log('📤 Envoi de la requête d\'upload...');
      
      const response = await api.post('/ocr/documents/', formData, {
        headers: { 
          'Content-Type': 'multipart/form-data',
        },
        timeout: 60000,
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          console.log(`📤 Progression: ${progress}%`);
        }
      });
      
      console.log('✅ Upload réussi:', response.data);
      setSuccess(`Document "${file.name}" uploadé avec succès !`);
      
      // ✅ Attendre un peu pour que le backend traite l'OCR puis recharger
      setTimeout(() => {
        fetchDocuments();
      }, 2000); // Augmenté à 2 secondes pour laisser le temps au backend
      
    } catch (error) {
      console.error('❌ Erreur upload détaillée:', error);
      
      let errorMessage = 'Erreur lors de l\'upload du document';
      
      if (error.response) {
        console.error('📡 Réponse erreur:', error.response);
        if (error.response.data?.error) {
          errorMessage = `Erreur serveur: ${error.response.data.error}`;
        } else if (error.response.status === 413) {
          errorMessage = 'Fichier trop volumineux (max 10MB)';
        } else if (error.response.status === 403) {
          errorMessage = 'Accès refusé. Vous devez être un étudiant.';
        } else if (error.response.status === 401) {
          errorMessage = 'Session expirée. Veuillez vous reconnecter.';
        } else {
          errorMessage = `Erreur serveur (${error.response.status})`;
        }
      } else if (error.request) {
        console.error('🌐 Pas de réponse:', error.request);
        errorMessage = 'Impossible de contacter le serveur. Vérifiez votre connexion.';
      } else {
        errorMessage = `Erreur: ${error.message}`;
      }
      
      setError(`❌ ${errorMessage}`);
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  // FONCTION POUR OUVIR LE DOCUMENT
  const handleView = async (documentId, filename) => {
    try {
      setViewing(prev => ({ ...prev, [documentId]: true }));
      setError('');

      console.log('👁️ Tentative d\'ouverture du document:', filename);

      const response = await api.get(`/ocr/documents/download/${documentId}/`, {
        responseType: 'blob'
      });

      console.log('✅ Fichier récupéré, création du blob...');

      const blob = new Blob([response.data]);
      const blobUrl = window.URL.createObjectURL(blob);

      const newWindow = window.open(blobUrl, '_blank');
      
      if (!newWindow) {
        throw new Error('Popup bloqué. Veuillez autoriser les popups pour ce site.');
      }

      setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
      }, 1000);

      console.log('✅ Document ouvert avec succès!');
      
    } catch (error) {
      console.error('❌ Erreur ouverture document:', error);
      
      try {
        console.log('🔄 Tentative de téléchargement comme fallback...');
        await handleDownload(documentId, filename);
      } catch (downloadError) {
        console.error('❌ Les deux méthodes ont échoué:', downloadError);
        setError(`❌ Impossible d'ouvrir le document: ${filename}`);
      }
    } finally {
      setViewing(prev => ({ ...prev, [documentId]: false }));
    }
  };
  const allDocumentsUploaded = () =>
    allowedTypes.every((type) =>
      documents.some((doc) => doc.document_type === type)
    );
  const handleNext = () => {
    if (documents.length === 0) {
      alert("⚠️ Vous devez télécharger vos documents avant de continuer.");
      return;
    }

    const overall = computeOverallScholarshipScore(documents);
    const amountTND = Math.round((overall.percentage / 100) * ANNUAL_FEES);

    const scholarshipType = overall.tier;

    const result = {
      scholarship_type: scholarshipType,
      amount: amountTND,
      global_score: overall.score,
      percentage: overall.percentage,
      score_min: THRESHOLD_ENCOURAGEMENT,
      score_max: THRESHOLD_EXCELLENCE,
      nb_grades: overall.count,
      annual_fees: ANNUAL_FEES,
    };

    console.log("📤 OCR RESULT envoyé à DemandeBourse:", result);

    if (onValidated) {
      onValidated({
        documents: documents,
        ocrResult: result,
      });
    }
  };

  // Scoring configuration (must match backend ocr/scoring.py)
  const COEF_GENERAL_AVERAGE = 1.5;
  const COEF_ECTS = 0.8;
  const THRESHOLD_EXCELLENCE = 75.0;
  const THRESHOLD_MERIT = 60.0;
  const THRESHOLD_ENCOURAGEMENT = 45.0;
  // Hardcoded annual school fees (en euros)
  const ANNUAL_FEES = 7000;
  // Exchange rate EUR -> TND (configurable). Update if needed.
  const EUR_TO_TND = 1;

  // Calculate scholarship score from extracted academic data
  const computeScholarshipScore = (doc) => {
    try {
      const extracted = doc.extracted_data || {};
      
      // Extract general_average and ects_credits from Pydantic output
      let general_average = null;
      let ects_credits = null;
      
      // New format: extracted.data with Pydantic fields
      if (extracted.data) {
        general_average = extracted.data.general_average;
        ects_credits = extracted.data.ects_credits;
      }
      // Fallback: legacy format
      else if (extracted.general_average !== undefined || extracted.ects_credits !== undefined) {
        general_average = extracted.general_average;
        ects_credits = extracted.ects_credits;
      }
      
      if (general_average === null && ects_credits === null) {
        return { score: 0, tier: 'none', percentage: 0, reason: 'No academic data' };
      }
      
      // Parse values
      const avg = general_average ? parseFloat(String(general_average).replace(',', '.')) : 0;
      const ects = ects_credits ? parseFloat(String(ects_credits)) : 0;
      
      // Calculate raw score: (avg * COEF_AVG) + (ects * COEF_ECTS)
      const rawScore = (avg * COEF_GENERAL_AVERAGE) + (ects * COEF_ECTS);
      
      // Normalize to /100: max raw = 20*1.5 + 60*0.8 = 78
      const MAX_RAW = 78.0;
      const normalizedScore = Math.min(100, Math.max(0, (rawScore / MAX_RAW) * 100));
      
      // Determine scholarship tier using new rules:
      // score > 70 => 'excellence' (100%)
      // 50 < score <= 70 => 'merite' (50%)
      // otherwise => 'none'
      let tier = 'none';
      let percentage = 0;
      let reason = '';

      if (normalizedScore >= THRESHOLD_EXCELLENCE) {
        tier = 'excellence';
        percentage = 100;
        reason = `Score ${normalizedScore.toFixed(2)}/100 ≥ ${THRESHOLD_EXCELLENCE}`;
      } else if (normalizedScore >= THRESHOLD_MERIT) {
        tier = 'merite';
        percentage = 50;
        reason = `Score ${normalizedScore.toFixed(2)}/100 entre ${THRESHOLD_MERIT} et ${THRESHOLD_EXCELLENCE}`;
      } else if (normalizedScore >= THRESHOLD_ENCOURAGEMENT) {
        tier = 'encouragement';
        percentage = 25;
        reason = `Score ${normalizedScore.toFixed(2)}/100 entre ${THRESHOLD_ENCOURAGEMENT} et ${THRESHOLD_MERIT}`;
      } else {
        tier = 'none';
        percentage = 0;
        reason = `Score ${normalizedScore.toFixed(2)}/100 < ${THRESHOLD_ENCOURAGEMENT}`;
      }

      return {
        score: Math.round(normalizedScore * 100) / 100,
        tier,
        percentage,
        reason,
      };
    } catch (e) {
      console.error('Error computing scholarship score:', e);
      return { score: 0, tier: 'none', percentage: 0, reason: 'Error calculating score' };
    }
  };

  // Compute overall scholarship score from all academic transcripts
  // Formula: average of individual document scores = (score_doc1 + score_doc2 + ... + score_docN) / N
  const computeOverallScholarshipScore = (docs) => {
    try {
      const academicDocs = (docs || []).filter(d => d.document_type === 'academic');

      if (academicDocs.length === 0) {
        return { score: 0, tier: 'none', percentage: 0, reason: 'Aucun relevé de notes traité', count: 0 };
      }

      // Calculate individual scores for each document
      const individualScores = academicDocs.map(doc => {
        const extracted = doc.extracted_data || {};
        let general_average = null;
        let ects_credits = null;

        if (extracted.data) {
          general_average = extracted.data.general_average;
          ects_credits = extracted.data.ects_credits;
        } else if (extracted.general_average !== undefined || extracted.ects_credits !== undefined) {
          general_average = extracted.general_average;
          ects_credits = extracted.ects_credits;
        }

        const avg = general_average ? parseFloat(String(general_average).replace(',', '.')) : 0;
        const ects = ects_credits ? parseFloat(String(ects_credits)) : 0;
        const rawScore = (avg * COEF_GENERAL_AVERAGE) + (ects * COEF_ECTS);
        const MAX_RAW = 78.0;
        return Math.min(100, Math.max(0, (rawScore / MAX_RAW) * 100));
      });

      // Average the individual scores
      const overallScore = individualScores.reduce((a, b) => a + b, 0) / individualScores.length;
      const normalizedScore = Math.round(overallScore * 100) / 100;

      let tier = 'none';
      let percentage = 0;
      let reason = '';

      if (normalizedScore >= THRESHOLD_EXCELLENCE) {
        tier = 'excellence';
        percentage = 100;
        reason = `Score ${normalizedScore.toFixed(2)}/100 ≥ ${THRESHOLD_EXCELLENCE}`;
      } else if (normalizedScore >= THRESHOLD_MERIT) {
        tier = 'merite';
        percentage = 50;
        reason = `Score ${normalizedScore.toFixed(2)}/100 entre ${THRESHOLD_MERIT} et ${THRESHOLD_EXCELLENCE}`;
      } else if (normalizedScore >= THRESHOLD_ENCOURAGEMENT) {
        tier = 'encouragement';
        percentage = 25;
        reason = `Score ${normalizedScore.toFixed(2)}/100 entre ${THRESHOLD_ENCOURAGEMENT} et ${THRESHOLD_MERIT}`;
      } else {
        tier = 'none';
        percentage = 0;
        reason = `Score ${normalizedScore.toFixed(2)}/100 < ${THRESHOLD_ENCOURAGEMENT}`;
      }

      return {
        score: normalizedScore,
        tier,
        percentage,
        reason,
        count: academicDocs.length,
      };
    } catch (e) {
      console.error('Error computing overall scholarship score:', e);
      return { score: 0, tier: 'none', percentage: 0, reason: 'Erreur calcul score', count: 0 };
    }
  };

  // Get display label for scholarship tier
  const getScholarshipLabel = (tier) => {
    const labels = {
      excellence: '🏆 Bourse d’Excellence (100%)',
      merite: '🎓 Bourse de Mérite (50%)',
      encouragement: '📘 Bourse d’Encouragement (25%)',
      none: '❌ Non éligible'
    };
    return labels[tier] || 'Non déterminé';
  };

  // FONCTION DE TÉLÉCHARGEMENT
  const handleDownload = async (documentId, filename) => {
    try {
      setDownloading(prev => ({ ...prev, [documentId]: true }));
      setError('');

      console.log(`📥 Début du téléchargement: ${filename}`);

      const response = await api.get(`/ocr/documents/download/${documentId}/`, {
        responseType: 'blob',
        timeout: 30000
      });

      console.log('✅ Réponse reçue, création du blob...');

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

      console.log('✅ Téléchargement terminé avec succès!');
      setSuccess(`Fichier "${filename}" téléchargé avec succès!`);

    } catch (error) {
      console.error('❌ Erreur téléchargement:', error);
      setError(`❌ Échec du téléchargement: ${filename}`);
    } finally {
      setDownloading(prev => ({ ...prev, [documentId]: false }));
    }
  };

  const handleDelete = async (documentId) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer ce document ?')) {
      try {
        await api.delete(`/ocr/documents/delete/${documentId}/`);
        setSuccess('Document supprimé avec succès');
        fetchDocuments();
      } catch (error) {
        setError('❌ Erreur lors de la suppression du document');
      }
    }
  };

  // ✅ Ajout de la fonction pour forcer le traitement OCR
  const handleForceOCR = async (documentId) => {
    if (window.confirm('Forcer le traitement OCR de ce document ?')) {
      try {
        setSuccess('🔄 Traitement OCR en cours...');
        const response = await api.post(`/ocr/documents/${documentId}/process/`);
        console.log('✅ Traitement OCR forcé:', response.data);
        setSuccess('Traitement OCR lancé. Actualisez dans quelques secondes.');
        
        // Attendre et recharger
        setTimeout(() => {
          fetchDocuments();
        }, 3000);
      } catch (error) {
        console.error('❌ Erreur traitement OCR:', error);
        setError('❌ Impossible de lancer le traitement OCR');
      }
    }
  };

  // Restore full upload cards in the UI. Backend only processes 'academic' automatically.
  const documentTypes = [
    { type: 'identity', label: "Pièce d'identité", icon: '🆔', description: "Carte d'identité, passeport", accept: ".jpg,.jpeg,.png,.pdf" },
    { type: 'academic', label: "Relevé de notes", icon: '📊', description: "Dernier relevé de notes officiel", accept: ".jpg,.jpeg,.png,.pdf" },
    { type: 'financial', label: "Relevé bancaire", icon: '💰', description: "Relevé des 3 derniers mois", accept: ".jpg,.jpeg,.png,.pdf" },
    { type: 'residence', label: "Justificatif de domicile", icon: '🏠', description: "Facture récente", accept: ".jpg,.jpeg,.png,.pdf" },
    { type: 'photo_identity', label: "Photo d'identité", icon: '📄', description: "Photo d'identité récente", accept: ".jpg,.jpeg,.png,.pdf,.doc,.docx" },
  ];

  const getDocumentTypeInfo = (type) => {
    return documentTypes.find(doc => doc.type === type) || documentTypes[4];
  };

  const handleRetry = () => {
    setError('');
    fetchDocuments();
  };

  // Composant pour les cartes d'upload
  const UploadCard = ({ docType }) => (
    <div key={docType.type} className="upload-card">
      <div className="upload-icon">{docType.icon}</div>
      <div className="upload-info">
        <h4>{docType.label}</h4>
        <p>{docType.description}</p>
        <p className="file-requirements">Max. 10MB • {docType.accept.replace(/\./g, '').toUpperCase()}</p>
      </div>
      <label className={`upload-btn ${uploading ? 'uploading' : ''}`}>
        <input
          type="file"
          onChange={(e) => handleFileUpload(e, docType.type)}
          disabled={uploading}
          accept={docType.accept}
        />
        {uploading ? '📤 Envoi en cours...' : '📎 Choisir un fichier'}
      </label>
    </div>
  );

  return (
    <div className="documents-premium">
      <div className="documents-header">
        <h1>📁 Étape 1 : Upload des documents</h1>
        <p>Importez et gérez vos pièces justificatives</p>
      </div>

      {error && (
        <div className="documents-error">
          <div className="error-icon">⚠️</div>
          <div className="error-content">
            <div className="error-message">{error}</div>
            <button className="btn-retry" onClick={handleRetry}>🔄 Réessayer</button>
          </div>
          <button className="btn-close-error" onClick={() => setError('')}>✕</button>
        </div>
      )}

      {success && (
        <div className="documents-success">
          <div className="success-icon">✅</div>
          <div className="success-message">{success}</div>
          <button className="btn-close-success" onClick={() => setSuccess('')}>✕</button>
        </div>
      )}

      <section className="upload-section">
        <h2>📤 Importer un nouveau document</h2>
        <div className="upload-grid">
          {documentTypes.map((docType) => (
            <UploadCard key={docType.type} docType={docType} />
          ))}
        </div>
      </section>

      <section className="documents-list-section">
        <div className="section-header">
          <h2>📋 Mes Documents ({documents.length})</h2>
          <button className="btn-refresh" onClick={fetchDocuments} disabled={loading}>
            {loading ? '🔄...' : '🔄 Actualiser'}
          </button>
        </div>

        {loading ? (
          <div className="documents-loading">
            <div className="loading-spinner"></div>
            <p>Chargement de vos documents...</p>
          </div>
        ) : documents.length === 0 ? (
          <div className="no-documents">
            <div className="no-docs-icon">📭</div>
            <h3>Aucun document uploadé</h3>
            <p>Commencez par importer vos documents ci-dessus</p>
          </div>
        ) : (
          <div className="documents-grid">
            {documents.map(doc => {
              const typeInfo = getDocumentTypeInfo(doc.document_type);
              const isDownloading = downloading[doc.id] || false;
              const isViewing = viewing[doc.id] || false;
              const status = getDocumentStatus(doc);
              
              return (
                <div className="document-card" key={doc.id}>
                  <div className="document-header">
                    <div className="document-icon">{typeInfo.icon}</div>
                    <div className="document-info">
                      <h4>{typeInfo.label}</h4>
                      <p className="document-filename">{doc.original_filename}</p>
                    </div>
                    <div className="document-status">
                      <span className={`status-badge ${status.class}`}>
                        {status.text}
                      </span>
                    </div>
                  </div>

                  <div className="document-details">
                    <div className="detail-item">
                      <span className="detail-label">Taille:</span>
                      <span className="detail-value">
                        {doc.file_size_display || 
                         (doc.file_size ? `${(doc.file_size / 1024).toFixed(1)} KB` : 'N/A')}
                      </span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-label">Uploadé le:</span>
                      <span className="detail-value">
                        {doc.uploaded_at ? new Date(doc.uploaded_at).toLocaleDateString('fr-FR') : 'N/A'}
                      </span>
                    </div>
                    
                    {/* ✅ Affichage des données extraites pour les relevés de notes */}
                    {doc.document_type === 'academic' && renderExtractedData(doc)}
                    
                    {doc.is_verified && doc.verified_by_name && (
                      <div className="detail-item">
                        <span className="detail-label">Vérifié par:</span>
                        <span className="detail-value">{doc.verified_by_name}</span>
                      </div>
                    )}
                  </div>

                  <div className="document-actions">
                    <button
                      onClick={() => handleView(doc.id, doc.original_filename)}
                      className="btn-action view"
                      disabled={isViewing}
                      title="Voir le document"
                    >
                      {isViewing ? '⏳' : '👁️'} Voir
                    </button>

                    <button
                      onClick={() => handleDownload(doc.id, doc.original_filename)}
                      className="btn-action download"
                      disabled={isDownloading}
                      title="Télécharger le document"
                    >
                      {isDownloading ? '⏳' : '📥'} Télécharger
                    </button>

                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="btn-action delete"
                      title="Supprimer le document"
                    >
                      🗑️ Supprimer
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Scholarship summary calculated across all transcripts - displayed at the bottom */}
        {!loading && documents.length > 0 && (() => {
          const overall = computeOverallScholarshipScore(documents);
          // Montant estimé basé sur les frais annuels et le pourcentage de bourse
          const amountEUR = Math.round((overall.percentage / 100) * ANNUAL_FEES);
          const amountTND = Math.round(amountEUR * EUR_TO_TND);
          const feesTND = Math.round(ANNUAL_FEES * EUR_TO_TND);
          return (
            <div style={{ margin: '24px 0 12px 0', padding: '16px', background: '#eef2ff', borderRadius: 8, borderLeft: '4px solid #3b82f6' }}>
              <div style={{ fontWeight: '700', fontSize: '1.1rem' }}>{getScholarshipLabel(overall.tier)}</div>
              <div style={{ marginTop: 8 }}>
                Score global: <strong style={{ fontSize: '1.2em' }}>{overall.score}/100</strong> — ({overall.percentage}%)
              </div>
              <div style={{ marginTop: 8 }}>
                Montant estimé: <strong>{amountTND.toLocaleString('fr-FR')} TND</strong> (Frais annuels: {feesTND.toLocaleString('fr-FR')} TND)
              </div>
              <div style={{ fontSize: '0.9rem', opacity: 0.9, marginTop: 8 }}>
                {overall.reason} — Basé sur {overall.count} relevé(s) de notes
              </div>
            </div>
          );
        })()}

      </section>
      <div className="next-button-container">
        <button onClick={handleNext} className="btn-next" disabled={!allDocumentsUploaded()}>
          ➡️ Suivant
        </button>
       </div>
    </div>
  );
};

export default Documents;