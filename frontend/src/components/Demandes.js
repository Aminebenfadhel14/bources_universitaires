import React, { useState, useEffect } from "react";
import "./Demandes.css";
import api from "../api";
import { useNavigate } from "react-router-dom";

const Demandes = ({ documents, onBack, onSuccess, ocrResult }) => {
  const navigate = useNavigate();
  const [successMessage, setSuccessMessage] = useState("");
  const [formData, setFormData] = useState({ title: "", description: "" });

  // Champs automatiques depuis OCR
  const [autoScholarshipType, setAutoScholarshipType] = useState(
    ocrResult?.scholarship_type || ""
  );
  const [autoAmount, setAutoAmount] = useState(ocrResult?.amount || 0);
  const [autoScore, setAutoScore] = useState(ocrResult?.global_score || 0);

  useEffect(() => {
    if (ocrResult) {
      setAutoScholarshipType(ocrResult.scholarship_type || "");
      setAutoAmount(ocrResult.amount || 0);
      setAutoScore(ocrResult.global_score || 0);
    }
  }, [ocrResult]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // On envoie exactement le type de bourse de l'OCR
    const newApp = {
      scholarship_type: autoScholarshipType,
      title: formData.title,
      description: formData.description,
      amount_requested: Number(autoAmount),
      score: Number(autoScore),
    };

    try {
      await api.post("/users/applications/", newApp);
      setSuccessMessage("✅ Demande envoyée avec succès !");
      setFormData({ title: "", description: "" });
      
      if (onSuccess) onSuccess();
      setTimeout(() => navigate("/"), 1000);
    } catch (error) {
      console.error("❌ Erreur lors de l'envoi :", error.response?.data || error);
      setSuccessMessage("❌ Erreur lors de l'envoi de la demande");
    }
  };

  // Le bouton Ajouter est activé seulement si les deux champs sont remplis
  const isSubmitEnabled =
    formData.title.trim() !== "" && formData.description.trim() !== "";

  return (
    <div className="demandes-container">
      <h2>📝 Étape 3: Demandes de Bourse</h2>
      {successMessage && <div className="success-message">{successMessage}</div>}

      <form className="demande-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Type de bourse</label>
          <input
            type="text"
            value={autoScholarshipType}
            disabled
            className="input-disabled"
          />
        </div>

        <div className="form-group">
          <label>Titre</label>
          <input
            type="text"
            value={formData.title}
            onChange={(e) =>
              setFormData({ ...formData, title: e.target.value })
            }
            required
          />
        </div>

        <div className="form-group">
          <label>Description</label>
          <textarea
            value={formData.description}
            onChange={(e) =>
              setFormData({ ...formData, description: e.target.value })
            }
            required
          />
        </div>

        <div className="form-group">
          <label>Montant estimé (TND)</label>
          <input
            type="number"
            value={autoAmount}
            disabled
            className="input-disabled"
          />
        </div>
        <div className="form-group">
          <label>Score global</label>
          <input
            type="number"
            value={autoScore}
            disabled
            className="input-disabled"
          />
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onBack}
          >
            ⬅️ Retour
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!isSubmitEnabled}
          >
            ➕ Ajouter la demande
          </button>
        </div>
      </form>
    </div>
  );
};

export default Demandes;
