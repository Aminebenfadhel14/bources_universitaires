from rest_framework.views import APIView
from rest_framework.response import Response
from .faq_data import FAQS

class ChatbotView(APIView):
    authentication_classes = []
    permission_classes = []

    def matches_faq(self, message, faq_keywords):
        """
        Vérifie si au moins 2 mots de la FAQ sont dans le message
        """
        # Nettoyer le message : minuscules et supprimer la ponctuation
        message_clean = message.lower()
        # Liste des mots du message (supprime les mots trop courts comme "de", "le", etc.)
        message_words = {word for word in message_clean.split() if len(word) > 2}
        
        # Tous les mots de toutes les keywords de la FAQ
        keyword_words = set()
        for kw in faq_keywords:
            # Convertir chaque keyword en minuscules et split
            kw_words = kw.lower().split()
            # Ajouter seulement les mots significatifs
            keyword_words.update([w for w in kw_words if len(w) > 2])
        
        # Trouver les mots en commun
        common = message_words.intersection(keyword_words)
        
        # DEBUG: Pour voir ce qui est comparé
        # print(f"Message words: {message_words}")
        # print(f"Keyword words: {keyword_words}")
        # print(f"Common: {common}")
        
        # Retourne True si au moins 2 mots en commun
        return len(common) >= 2

    def find_matching_faq(self, message):
        """
        Trouve la FAQ qui correspond le mieux au message
        """
        best_match = None
        best_score = 0
        
        for faq in FAQS:
            # Préparer tous les mots clés de cette FAQ
            all_keywords = [faq['category']] + faq['keywords']
            
            # Calculer le score de matching
            message_words = {word for word in message.lower().split() if len(word) > 2}
            keyword_words = set()
            
            for kw in all_keywords:
                kw_words = kw.lower().split()
                keyword_words.update([w for w in kw_words if len(w) > 2])
            
            common = message_words.intersection(keyword_words)
            score = len(common)
            
            # Garder la meilleure correspondance
            if score > best_score:
                best_score = score
                best_match = faq
        
        # Retourne la FAQ seulement si score >= 2
        return best_match if best_score >= 2 else None

    def post(self, request):
        try:
            raw_message = request.data.get("message", "").strip()
            if not raw_message:
                return Response({"answer": "Veuillez entrer une question."})

            message = raw_message.lower()

            # --- Greeting detection ---
            greetings = ["bonjour", "salut", "hello", "hi", "bonsoir", "coucou"]

            # Case 1: message is only a greeting
            if message in greetings:
                return Response({"answer": "Bonjour ! Comment puis-je vous aider concernant les bourses universitaires ?"})

            # Case 2: greeting is part of a longer message → include short greeting
            greeting_response = None
            if any(greet in message for greet in greetings):
                greeting_response = "Bonjour !"

            # --- Détection upload (traitement spécial) ---
            upload_keywords = ["upload", "télécharg", "document", "joindre", "fichier", 
                             "pièce jointe", "envoyer", "déposer", "ajouter"]
            
            if any(keyword in message for keyword in upload_keywords):
                answers = []
                if greeting_response:
                    answers.append(greeting_response)
                
                answers.append("Je peux vous aider à uploader vos documents !\n\n")
                answers.append("**Pour uploader vos documents :**\n")
                answers.append("1. Dites-moi : 'Je veux uploader mes documents'\n")
                answers.append("2. Utilisez le bouton 📎 'Joindre un fichier' ci-dessous\n\n")
                answers.append("**Documents requis :**\n")
                answers.append("• Pièce d'identité\n• Relevé de notes\n• Relevé bancaire\n")
                answers.append("• Justificatif de domicile\n• Photo d'identité\n")
                
                return Response({"answer": "\n".join(answers)})

            # --- Utilisez la nouvelle fonction de matching ---
            faq = self.find_matching_faq(message)

            if not faq:
                answer_parts = []
                if greeting_response:
                    answer_parts.append(greeting_response)
                
                answer_parts.append("Je ne suis pas sûr d'avoir bien compris votre question.")
                answer_parts.append("\n\n**Voici ce dont je peux parler :**")
                
                # Lister les catégories disponibles
                categories = set([f['category'] for f in FAQS])
                for cat in categories:
                    answer_parts.append(f"• {cat.capitalize()}")
                
                answer_parts.append("\n\n**Ou si vous voulez uploader des documents,** dites-moi :")
                answer_parts.append("'Je veux uploader mes documents'")
                
                return Response({"answer": "\n".join(answer_parts)})

            # --- Build answer ---
            answers = []
            if greeting_response:
                answers.append(greeting_response)

            # Détection d'actions spécifiques
            definition_keywords = ["définition", "définis", "c’est quoi", "c'est quoi", 
                                 "explication", "définir", "ce qu’est", "me dire", "signifie"]
            document_keywords = ["document", "justificatif", "papier", "faut quoi", 
                               "dossier", "formulaire", "preuve", "démarche", "fournir", "nécessaire", "besoin"]

            action_definition = any(word in message for word in definition_keywords)
            action_document = any(word in message for word in document_keywords)

            if action_definition:
                answers.append(f"**{faq['category'].capitalize()}**\n{faq.get('definition', faq['description'])}")

            elif action_document:
                # Essayer d'extraire les points de la réponse
                import re
                doc_points = re.findall(r'\d+[\.\)]?\s*.+', faq["answer"])
                if doc_points:
                    answers.append(f"**Documents pour {faq['category'].capitalize()} :**")
                    for point in doc_points[:5]:  # Limiter à 5 points max
                        answers.append(f"• {point.strip('1234567890.) ')}")
                else:
                    answers.append(faq["answer"])

            else:
                # Réponse complète par défaut
                answers.append(faq["answer"])

            # Ajouter une suggestion pour plus d'info
            if not action_definition and not action_document:
                answers.append(f"\n**Pour plus de détails :**")
                answers.append(f"- Dites 'Définition {faq['category']}' pour savoir ce que c'est")
                answers.append(f"- Dites 'Documents {faq['category']}' pour voir les papiers nécessaires")

            answer_text = "\n\n".join(answers)
            return Response({"answer": answer_text})

        except Exception as e:
            import traceback
            traceback.print_exc()
            return Response({"answer": f"Erreur serveur : {str(e)}"}, status=500)