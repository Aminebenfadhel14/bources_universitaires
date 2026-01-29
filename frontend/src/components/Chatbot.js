import React, { useState, useRef, useEffect } from "react";
import "./Chatbot.css";

const Chatbot = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const requiredDocs = [
    {
      type: "identity",
      name: "Pièce d'identité (carte nationale, passeport, permis de conduire)",
    },
    { type: "academic", name: "Relevé de notes des deux dernières années" },
    { type: "financial", name: "Relevé bancaire des 3 derniers mois" },
    {
      type: "residence",
      name: "Justificatif de domicile (facture d'électricité, eau, etc.)",
    },
    { type: "photo_identity", name: "Photo d'identité récente" },
  ];

  const [currentDocIndex, setCurrentDocIndex] = useState(0);
  const [uploadedDocs, setUploadedDocs] = useState([]);
  const [isUploadMode, setIsUploadMode] = useState(false);

  // Fonction pour récupérer le token CSRF
  const getCSRFToken = () => {
    const name = "csrftoken";
    let cookieValue = null;
    if (document.cookie && document.cookie !== "") {
      const cookies = document.cookie.split(";");
      for (let i = 0; i < cookies.length; i++) {
        const cookie = cookies[i].trim();
        if (cookie.substring(0, name.length + 1) === name + "=") {
          cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
          break;
        }
      }
    }
    return cookieValue;
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Message de bienvenue initial
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          sender: "bot",
          text: "Bonjour ! Je suis votre assistant pour les bourses universitaires. Je peux vous aider avec :\n• Les questions sur les bourses\n• L'upload de vos documents\n\nComment puis-je vous aider ?",
        },
      ]);
    }
    // Vérifie l'authentification au chargement
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const response = await fetch("http://localhost:8000/api/users/me/", {
        method: "GET",
        credentials: "include",
      });
      setIsAuthenticated(response.ok);
      if (!response.ok) {
        console.log("Utilisateur non authentifié");
      }
    } catch (error) {
      console.error("Erreur vérification auth:", error);
      setIsAuthenticated(false);
    }
  };

  const pollOCRResult = async (
    docId,
    {
      maxAttempts = 12,
      initialDelay = 1000, // ms
      maxDelay = 5000,
    } = {}
  ) => {
    // Exponential backoff: delay = initialDelay * 1.5^attempt (capped)
    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const res = await fetch(
            `http://localhost:8000/api/ocr/documents/${docId}/`,
            {
              method: "GET",
              credentials: "include",
            }
          );

          if (!res.ok) {
            // si 404 ou 5xx → on laisse retenter, mais log
            console.warn(
              `pollOCRResult: status ${res.status} (attempt ${attempt + 1})`
            );
          }

          const data = await res.json().catch(() => null);

          // Si backend renvoie directement extracted_data dans la GET -> on le prend
          if (data) {
            // Si l'OCR est immédiatement présent ou la réponse contient extracted_data -> succès
            if (
              data.extracted_data &&
              Object.keys(data.extracted_data).length > 0
            ) {
              return data;
            }

            // Normalisé: certains backends mettent un status
            const status = (data.extraction_status || data.status || "")
              .toString()
              .toLowerCase();

            if (
              status === "completed" ||
              status === "done" ||
              status === "finished"
            ) {
              return data;
            }

            if (status === "failed" || status === "error") {
              console.error("pollOCRResult: extraction failed on server", data);
              return null;
            }

            // Sinon : still pending/processing
          }
        } catch (errInner) {
          console.warn("pollOCRResult: fetch error (will retry)", errInner);
        }

        // calcul de délai exponentiel + jitter
        const delay = Math.min(
          maxDelay,
          Math.round(initialDelay * Math.pow(1.5, attempt))
        );
        // petit jitter pour éviter thundering herd
        const jitter = Math.round((Math.random() - 0.5) * 200);
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(200, delay + jitter))
        );
      }

      console.warn("pollOCRResult: max attempts reached");
      return null;
    } catch (err) {
      console.error("pollOCRResult final error:", err);
      return null;
    }
  };

  const handleChatbotFileUpload = async (file) => {
    if (!isUploadMode || currentDocIndex >= requiredDocs.length) return;

    const docType = requiredDocs[currentDocIndex].type;
    const docName = requiredDocs[currentDocIndex].name;

    // Ajout d'un message d'envoi (unique)
    setMessages((prev) => {
      // si le dernier message est déjà l'envoi pour ce doc, on évite duplication
      const last = prev[prev.length - 1];
      if (
        last &&
        last.sender === "bot" &&
        last.text &&
        last.text.includes(`Envoi de votre ${docName}`)
      ) {
        return prev;
      }
      return [
        ...prev,
        { sender: "bot", text: `📤 Envoi de votre ${docName} en cours...` },
      ];
    });

    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", docType);

    const csrfToken = getCSRFToken();

    try {
      const response = await fetch("http://localhost:8000/api/ocr/documents/", {
        method: "POST",
        body: formData,
        credentials: "include",
        headers: csrfToken ? { "X-CSRFToken": csrfToken } : {},
      });

      // cas permission/session
      if (response.status === 403) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.detail ||
            errorData.error ||
            "Permission refusée. Vérifiez que vous êtes connecté en tant qu'étudiant."
        );
      }
      if (response.status === 401) {
        setIsAuthenticated(false);
        throw new Error("Session expirée. Veuillez vous reconnecter.");
      }
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Erreur ${response.status} lors de l'upload: ${errorText}`
        );
      }

      const data = await response.json();
      console.log("Réponse succès (POST upload):", data);

      // Ajout local du type uploadé
      setUploadedDocs((prev) => [...prev, docType]);

      // Retirer le message "en cours" et ajouter message reçu
      setMessages((prev) => {
        const withoutLast = prev.slice(0, -1);
        return [
          ...withoutLast,
          { sender: "bot", text: `✅ ${docName} reçu par le serveur.` },
        ];
      });

      // Si backend a déjà extrait des données pendant le POST (cas possible),
      // on les utilise sans poller.
      if (docType === "academic") {
        setMessages((prev) => [
          ...prev,
          {
            sender: "bot",
            text: `📚 Relevé de notes reçu avec succès !`,
          },
        ]);
      }
      

      // Emit event to notify Documents component (optionnel mais pratique)
      try {
        window.dispatchEvent(new CustomEvent("documentsUpdated"));
      } catch (e) {
        console.warn("Impossible d'émettre documentsUpdated", e);
      }

      // Passe au document suivant ou termine
      if (currentDocIndex + 1 < requiredDocs.length) {
        const nextDoc = requiredDocs[currentDocIndex + 1];
        setCurrentDocIndex((prev) => prev + 1);

        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              sender: "bot",
              text: `Parfait ! Maintenant, veuillez fournir :\n📄 ${nextDoc.name}`,
            },
          ]);
        }, 800);
      } else {
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              sender: "bot",
              text: "🎉 Félicitations ! Tous vos documents ont été uploadés avec succès.\n\nVous pouvez maintenant :\n1. Vérifier vos documents dans votre espace\n2. Continuer vers l'étape suivante\n3. Me poser d'autres questions\n\nQue souhaitez-vous faire ?",
            },
          ]);
          setIsUploadMode(false);
          setCurrentDocIndex(0);
        }, 800);
      }

      return true;
    } catch (error) {
      console.error("Erreur upload détaillée:", error);

      setMessages((prev) => {
        // retire le dernier "en cours" si c'était le cas
        const last = prev[prev.length - 1];
        const withoutLast =
          last && last.text && last.text.includes("Envoi de votre")
            ? prev.slice(0, -1)
            : prev;
        return [
          ...withoutLast,
          {
            sender: "bot",
            text: `❌ ${error.message}\n\n${
              error.message.toLowerCase().includes("authent") ||
              error.message.toLowerCase().includes("connect")
                ? "Veuillez vous connecter avant de continuer."
                : "Veuillez réessayer avec un fichier valide ou un autre format."
            }`,
          },
        ];
      });

      // re-demande le même document sauf si erreur d'auth
      if (
        !error.message.toLowerCase().includes("authent") &&
        !error.message.toLowerCase().includes("connect")
      ) {
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              sender: "bot",
              text: `📄 ${docName}\n\nVeuillez sélectionner à nouveau ce document :`,
            },
          ]);
        }, 500);
      }

      return false;
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validation basique
    const validTypes = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    const maxSize = 10 * 1024 * 1024; // 10MB

    if (!validTypes.includes(file.type)) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "❌ Type de fichier non supporté. Formats acceptés : PDF, JPG, PNG, DOC, DOCX",
        },
      ]);
      return;
    }

    if (file.size > maxSize) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "❌ Fichier trop volumineux. Taille maximale : 10MB",
        },
      ]);
      return;
    }

    handleChatbotFileUpload(file);
    e.target.value = "";
  };

  const startUploadProcess = () => {
    // Vérifie l'authentification avant de commencer
    if (!isAuthenticated) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "🔐 Vous devez être connecté pour uploader des documents.\n\nVeuillez vous connecter d'abord, puis revenez me dire 'Je veux uploader mes documents'.",
        },
      ]);
      return;
    }

    setIsUploadMode(true);
    setCurrentDocIndex(0);
    setUploadedDocs([]);

    const firstDoc = requiredDocs[0];
    setMessages((prev) => [
      ...prev,
      {
        sender: "bot",
        text: `Parfait ! Je vais vous guider pour uploader vos documents.\n\n📋 **Documents requis :**\n${requiredDocs
          .map((doc) => `• ${doc.name}`)
          .join("\n")}\n\nCommençons avec le premier document :\n📄 **${
          firstDoc.name
        }**\n\nCliquez sur "Choisir un fichier" ci-dessous pour le sélectionner.`,
      },
    ]);
  };

  const handleSend = async () => {
    if (!input.trim()) return;

    const msg = input;
    setMessages((prev) => [...prev, { sender: "user", text: msg }]);
    setInput("");
    setIsTyping(true);

    const msgLower = msg.toLowerCase();

    try {
      // Détection de la volonté d'uploader (cette partie reste)
      const uploadKeywords = [
        "oui",
        "ok",
        "d'accord",
        "commence",
        "go",
        "je veux",
        "aide moi",
        "aide-moi",
        "je veux uploader",
      ];
      const wantsUpload = uploadKeywords.some((keyword) =>
        msgLower.includes(keyword)
      );

      if (
        wantsUpload &&
        (msgLower.includes("upload") ||
          msgLower.includes("document") ||
          msgLower.includes("aide") ||
          msgLower.includes("oui"))
      ) {
        startUploadProcess();
        setIsTyping(false);
        return;
      }

      // Envoie la requête au backend
      const response = await fetch("http://localhost:8000/api/chatbot/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg }),
      });

      if (!response.ok)
        throw new Error(`HTTP error! status: ${response.status}`);

      const data = await response.json();

      // Si la réponse contient des mots clés d'upload, active le bouton pièce jointe
      if (
        data.answer.toLowerCase().includes("upload") ||
        data.answer.toLowerCase().includes("document") ||
        data.answer.toLowerCase().includes("fichier")
      ) {
        // Le bouton sera visible
      }

      setMessages((prev) => [...prev, { sender: "bot", text: data.answer }]);
    } catch (error) {
      console.error("Erreur chatbot:", error);
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "Désolé, je rencontre des difficultés techniques.\n\nVous pouvez :\n1. Essayer de reformuler votre question\n2. Utiliser le bouton 📎 pour uploader directement\n3. Contacter le support",
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") handleSend();
  };

  const triggerFileInput = () => {
    if (!isAuthenticated) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "🔐 Vous devez être connecté pour uploader des documents.\n\nVeuillez vous connecter d'abord.",
        },
      ]);
      return;
    }
    fileInputRef.current?.click();
  };

  return (
    <div className="chatbot-container">
      <div className="chatbot-box">
        <div className="chatbot-header">
          🤖 Assistant Bourses Universitaires
        </div>

        <div className="chatbot-messages">
          {messages.map((msg, index) => (
            <div
              key={index}
              className={msg.sender === "user" ? "message-user" : "message-bot"}
            >
              {msg.text.split("\n").map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          ))}

          {isTyping && (
            <div className="message-bot typing-indicator">
              <span></span>
              <span></span>
              <span></span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="chatbot-input-area">
          {/* Zone de texte */}
          <div className="text-input-row">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={
                isUploadMode
                  ? "Ou tapez votre réponse ici..."
                  : "Posez votre question..."
              }
              disabled={isUploadMode && currentDocIndex < requiredDocs.length}
            />
            <button
              onClick={handleSend}
              disabled={isUploadMode && currentDocIndex < requiredDocs.length}
            >
              Envoyer
            </button>
          </div>

          {/* Bouton pièce jointe */}
          <button
            className="attachment-button"
            onClick={triggerFileInput}
            style={
              !isAuthenticated ? { opacity: 0.7, cursor: "not-allowed" } : {}
            }
          >
            <span className="attachment-icon">📎</span>
            {isAuthenticated
              ? "Joindre un fichier"
              : "Connectez-vous pour uploader"}
          </button>

          {/* Input fichier caché */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileSelect}
            className="file-input-hidden"
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
          />

          {/* Info formats */}
          <p className="file-info">
            Formats acceptés : PDF, JPG, PNG, DOC, DOCX • Max 10MB
          </p>

          {/* Si en mode upload guidé */}
          {isUploadMode && currentDocIndex < requiredDocs.length && (
            <div className="upload-guide">
              <div>
                <strong>Document demandé :</strong>{" "}
                {requiredDocs[currentDocIndex].name}
              </div>
              <div className="upload-progress">
                <div className="progress-bar">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${
                        (currentDocIndex / requiredDocs.length) * 100
                      }%`,
                    }}
                  ></div>
                </div>
                <span className="progress-text">
                  {currentDocIndex + 1}/{requiredDocs.length}
                </span>
              </div>
            </div>
          )}

          {/* Bouton pour annuler l'upload */}
          {isUploadMode && (
            <button
              className="cancel-btn"
              onClick={() => {
                setIsUploadMode(false);
                setCurrentDocIndex(0);
                setMessages((prev) => [
                  ...prev,
                  {
                    sender: "bot",
                    text: "Processus d'upload annulé. Que souhaitez-vous faire d'autre ?",
                  },
                ]);
              }}
            >
              Annuler l'upload guidé
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Chatbot;
