import React, { useState, useEffect, useRef } from "react";
import api from "../api";
import * as faceapi from "face-api.js";
import "./VerificationFaciale.css";

const VerificationFaciale = ({ onSuccess, onBack }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [currentDocument, setCurrentDocument] = useState(null);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);

  const videoRef = useRef(null);
  const videoStreamRef = useRef(null);

  // Charger les modèles face-api.js
  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = process.env.PUBLIC_URL + "/models";
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      console.log("✅ Face-api.js models loaded");
    };
    loadModels();
  }, []);

  // Charger le document photo_identity
  useEffect(() => {
    const fetchDocument = async () => {
      try {
        setLoading(true);
        const response = await api.get("/users/documents/");
        const docs = response.data;
        const photoIdentityDoc = docs.find(doc => doc.document_type === "photo_identity");

        if (photoIdentityDoc) {
          setCurrentDocument(photoIdentityDoc);
          setCameraOpen(true); // Ouvrir caméra automatiquement
        } else {
          setError("⚠️ Document 'Photo d'identité' manquant pour la vérification faciale.");
        }
      } catch (err) {
        console.error(err);
        setError("Erreur lors du chargement du document d'identité");
      } finally {
        setLoading(false);
      }
    };
    fetchDocument();
  }, []);

  // Démarrer la caméra
  useEffect(() => {
    const startCamera = async () => {
      if (!cameraOpen || !videoRef.current) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoRef.current.srcObject = stream;
        videoStreamRef.current = stream;
      } catch (err) {
        console.error("Erreur caméra:", err);
        setError("Impossible d'accéder à la caméra");
      }
    };
    startCamera();
  }, [cameraOpen]);

  const closeCamera = () => {
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach(track => track.stop());
      videoStreamRef.current = null;
    }
    setCameraOpen(false);
  };

  // Capturer la photo live et comparer
  const capturePhoto = async () => {
    if (!videoRef.current || !currentDocument || verifiedSuccess) return; // <- bloque si déjà vérifié

    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext("2d").drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

    const liveImgEl = new Image();
    liveImgEl.src = canvas.toDataURL("image/png");
    await new Promise(resolve => (liveImgEl.onload = resolve));

    const idImgEl = new Image();
    idImgEl.src = currentDocument.file;
    await new Promise(resolve => (idImgEl.onload = resolve));

    setVerificationPending(true);
    const similarity = await compareFaces(liveImgEl, idImgEl);
    setVerificationPending(false);

    if (similarity >= 65) {
      setVerifiedSuccess(true);
      closeCamera();  // Stop the camera
    }
  };

  const compareFaces = async (liveImg, idImg) => {
    try {
      const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
      const [liveDetection, idDetection] = await Promise.all([
        faceapi.detectSingleFace(liveImg, options).withFaceLandmarks().withFaceDescriptor(),
        faceapi.detectSingleFace(idImg, options).withFaceLandmarks().withFaceDescriptor(),
      ]);

      if (!liveDetection || !idDetection) {
        alert("❌ Visage non détecté.");
        return 0;
      }

      const distance = faceapi.euclideanDistance(liveDetection.descriptor, idDetection.descriptor);
      const similarity = calculateSimilarity(distance);

      // Afficher popup
      showSimilarityPopup(similarity);

      // POST **une seule fois si similaire et pas déjà vérifié**
      if (similarity >= 65 && !currentDocument.is_verified) {
        try {
          await api.post(`/users/documents/verify/${currentDocument.id}/`, 
            { similarity }, 
            { withCredentials: true }
          );
          currentDocument.is_verified = true; // Evite double POST
        } catch (err) {
          console.error("⚠️ Backend route failed:", err);
        }
      }

      return similarity;
    } catch (err) {
      console.error(err);
      alert("Erreur lors de la comparaison faciale");
      return 0;
    }
  };


  const calculateSimilarity = distance => {
    if (distance <= 0.4) return Math.min(100, 65 + ((0.4 - distance) / 0.4) * 25).toFixed(1);
    if (distance <= 0.5) return (60 + ((0.5 - distance) / 0.1) * 15).toFixed(1);
    if (distance <= 0.6) return (40 + ((0.6 - distance) / 0.1) * 20).toFixed(1);
    return Math.max(0, 40 - Math.min(40, ((distance - 0.6) / 0.4) * 40)).toFixed(1);
  };

  const showSimilarityPopup = similarity => {
    const resultDiv = document.createElement("div");
    resultDiv.className = "similarity-popup";

    const message = similarity >= 65 ? `✅ FORTE SIMILARITÉ\nScore: ${similarity}%` : `❌ FAIBLE SIMILARITÉ\nScore: ${similarity}%`;
    const color = similarity >= 65 ? "#4CAF50" : "#F44336";
    const statusText = similarity >= 65 ? "Statut: Vérifié" : "Statut: Non vérifié";

    resultDiv.innerHTML = `
      <h3 style="color: ${color}">Résultat de la comparaison</h3>
      <p>${message}</p>
      <p style="color:#666;">${statusText}</p>
      <button style="background: ${color}; color:white; border:none; padding:8px 16px; border-radius:5px; cursor:pointer;" onclick="this.parentElement.remove()">Fermer</button>
    `;
    document.body.appendChild(resultDiv);
  };

  return (
    <div className="verification-container">
      <h1>📁 Étape 2 : Vérification faciale</h1>
      {error && <p className="error">{error}</p>}
      {loading && <p>Chargement du document d'identité...</p>}

      {cameraOpen && (
        <div className="camera-container">
          <video ref={videoRef} autoPlay playsInline className="camera-video" />
          {verificationPending && <div className="verification-overlay">⏳ Vérification en cours...</div>}
          <div className="camera-controls">
            <button onClick={capturePhoto} className="btn btn-primary small-btn">📸 Prendre photo</button>
            <button onClick={closeCamera} className="btn btn-secondary small-btn">❌ Fermer</button>
          </div>
        </div>
      )}

      <div className="bottom-buttons">
        <button onClick={onBack} className="btn btn-secondary small-btn">⬅️ Retour</button>
        <button onClick={() => verifiedSuccess && onSuccess()} className="btn btn-primary small-btn" disabled={!verifiedSuccess}>➡️ Suivant</button>
      </div>
    </div>
  );
};

export default VerificationFaciale;
