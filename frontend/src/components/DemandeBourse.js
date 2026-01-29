import React, { useState } from "react";
import Documents from "./Documents";
import VerificationFaciale from "./VerificationFaciale";
import Demandes from "./Demandes";
import Chatbot from "./Chatbot"
import './DemandeBourse.css';

const DemandeBourse = () => {
  const [etape, setEtape] = useState(1);
  const [selectedRequestId, setSelectedRequestId] = useState(null); // ⬅️ ajouté
  const [currentDocuments, setCurrentDocuments] = useState([]);
  const [isVerified, setIsVerified] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);

  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  const nextStep = () => setEtape((e) => e + 1);
  const prevStep = () => setEtape((e) => e - 1);

  // 🔄 RESET COMPLET
  const resetFlow = () => {
    setCurrentDocuments([]);
    setIsVerified(false);
    setOcrResult(null);
    setSelectedRequestId(null); // ⬅️ très important !!!
    setEtape(1);
  };

  return (
    <div className="demande-wrapper">

      {/* 🔹 ÉTAPE 1 – DOCUMENTS */}
      {etape === 1 && (
        <Documents
          requestId={selectedRequestId}         // ⬅️ permet de reset correctement
          initialDocuments={currentDocuments}   // ⬅️ ne garder QUE ceux de la bonne demande
          onValidated={(data) => {
            console.log("📌 Données reçues depuis Documents() =>", data);

            // data = { documents: [...], ocrResult: {...}, requestId: X }
            setCurrentDocuments(data.documents);
            setOcrResult(data.ocrResult);
            setSelectedRequestId(data.requestId); // ⬅️ essentiel !
            nextStep();
          }}
        />
      )}

      {/* 🔹 ÉTAPE 2 – VERIFICATION FACIALE */}
      {etape === 2 && (
        <VerificationFaciale
          onSuccess={() => {
            setIsVerified(true);
            nextStep();
          }}
          onBack={prevStep}
        />
      )}

      {/* 🔹 ÉTAPE 3 – FORMULAIRE DE DEMANDE */}
      {etape === 3 && (
        <Demandes
          documents={currentDocuments}
          isVerified={isVerified}
          ocrResult={ocrResult}
          onBack={prevStep}
          onSuccess={resetFlow}   // ⬅️ remet tout à zéro
        />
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

export default DemandeBourse;
