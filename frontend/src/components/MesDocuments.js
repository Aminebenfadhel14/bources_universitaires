// src/pages/MesDocuments.js
import React, { useState, useEffect } from "react";
import api from "../api";
import "./MesDocuments.css";
import Chatbot from "./Chatbot";
import "./DemandeBourse.css"

const allowedTypes = ["identity", "academic", "financial", "residence", "photo_identity"];

const MesDocuments = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState({});
  const [downloading, setDownloading] = useState({});
  const [viewing, setViewing] = useState({});

  const [isChatbotOpen, setIsChatbotOpen] = useState(false);
  // Fetch documents from DB
  const fetchDocuments = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/users/documents/");
      const filtered = res.data.filter(doc => allowedTypes.includes(doc.document_type));
      setDocuments(filtered);
    } catch (err) {
      console.error(err);
      setError("❌ Erreur lors du chargement des documents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  // Delete document
  const handleDelete = async (documentId) => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer ce document ?")) return;
    try {
      await api.delete(`/users/documents/delete/${documentId}/`);
      setDocuments(prev => prev.filter(doc => doc.id !== documentId));
    } catch (err) {
      console.error(err);
      setError("❌ Erreur lors de la suppression du document");
    }
  };

  // Download document
  const handleDownload = async (documentId, filename) => {
    try {
      setDownloading(prev => ({ ...prev, [documentId]: true }));
      const res = await api.get(`/users/documents/download/${documentId}/`, { responseType: "blob" });
      const blob = new Blob([res.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      setSuccess({ [documentId]: `✅ "${filename}" téléchargé!` });
    } catch (err) {
      console.error(err);
      setError(`❌ Échec du téléchargement: ${filename}`);
    } finally {
      setDownloading(prev => ({ ...prev, [documentId]: false }));
    }
  };

  // View document in new tab
  const handleView = async (documentId, filename) => {
    try {
      setViewing(prev => ({ ...prev, [documentId]: true }));
      const res = await api.get(`/users/documents/download/${documentId}/`, { responseType: "blob" });
      const blob = new Blob([res.data]);
      const url = window.URL.createObjectURL(blob);
      const newWindow = window.open(url, "_blank");
      if (!newWindow) throw new Error("Popup bloqué. Autorisez les popups.");
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error(err);
      setError(`❌ Impossible d'ouvrir le document: ${filename}`);
    } finally {
      setViewing(prev => ({ ...prev, [documentId]: false }));
    }
  };

  return (
    <div className="mes-documents-container">
      <h1>📋 Mes Documents</h1>

      <div className="mes-documents-actions">
        <button onClick={fetchDocuments} disabled={loading}>
          {loading ? "🔄 Chargement..." : "🔄 Actualiser"}
        </button>
      </div>

      {error && <p className="error-message">{error}</p>}

      {loading ? (
        <p>Chargement de vos documents...</p>
      ) : documents.length === 0 ? (
        <p>Aucun document uploadé.</p>
      ) : (
        <div className="documents-grid">
          {documents.map(doc => (
            <div key={doc.id} className="document-card">
              <h4>{doc.document_type}</h4>
              <p className="filename">{doc.original_filename}</p>
              <p>Uploadé le: {new Date(doc.uploaded_at).toLocaleDateString("fr-FR")}</p>
              <p>
                Status: {doc.is_verified === true ? "✅ Vérifié" :
                         doc.is_verified === false ? "❌ Non vérifié" : "⏳ En attente"}
              </p>

              {success[doc.id] && <p className="success-message">{success[doc.id]}</p>}

              <div className="document-actions">
                <button onClick={() => handleView(doc.id, doc.original_filename)} disabled={viewing[doc.id]}>
                  {viewing[doc.id] ? "⏳" : "👁️ Voir"}
                </button>
                <button onClick={() => handleDownload(doc.id, doc.original_filename)} disabled={downloading[doc.id]}>
                  {downloading[doc.id] ? "⏳" : "📥 Télécharger"}
                </button>
                <button onClick={() => handleDelete(doc.id)}>🗑️ Supprimer</button>
              </div>
            </div>
          ))}
        </div>
      )}
      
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

export default MesDocuments;
