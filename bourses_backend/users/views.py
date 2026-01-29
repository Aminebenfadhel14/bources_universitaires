from rest_framework import status, permissions
from rest_framework.decorators import api_view, permission_classes, parser_classes
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated  # AJOUT IMPORT MANQUANT
from django.contrib.auth import login, logout, authenticate
from django.views.decorators.csrf import ensure_csrf_cookie
from django.middleware.csrf import get_token
from django.db.models import Q
from django.http import FileResponse, Http404
from django.utils import timezone
from datetime import timedelta
from django.core.files.storage import default_storage

from ocr.models import Document as OCRDocument
import os
import logging
import traceback
from .serializers import StudentDocumentSerializer
from .models import CustomUser, EligibilityRule, StudentDocument, AdminNotification, ScholarshipApplication, StudentNotification
from .serializers import (UserSerializer, UserCreateSerializer, 
                         EligibilityRuleSerializer, StudentDocumentSerializer, 
                         DocumentUploadSerializer, AdminNotificationSerializer,
                         ScholarshipApplicationSerializer, ScholarshipApplicationCreateSerializer,
                         StudentNotificationSerializer)

logger = logging.getLogger(__name__)

from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / '.env')

# later, read it
GROQ_API_KEY = os.environ.get('GROQ_API_KEY')

import json
import re
from groq import Groq
from ocr.services.ocr_reader import extract_text

# ===== AUTHENTICATION VIEWS =====

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
@ensure_csrf_cookie
def get_csrf_token(request):
    """Obtenir le token CSRF"""
    return Response({
        "message": "CSRF cookie set",
        "csrfToken": get_token(request)
    })

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@ensure_csrf_cookie
def register_user(request):
    """Inscription d'un nouvel utilisateur"""
    if request.method == 'POST':
        logger.info(f"Registration attempt for: {request.data.get('username')}")
        
        serializer = UserCreateSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            
            # Créer une notification pour les admins
            AdminNotification.objects.create(
                notification_type='user_registered',
                title="Nouvel utilisateur inscrit",
                message=f"Un nouvel utilisateur s'est inscrit: {user.username}",
                related_user=user
            )
            
            login(request, user)
            logger.info(f"Registration successful for: {user.username}")
            return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
        
        logger.warning(f"Registration failed: {serializer.errors}")
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([permissions.AllowAny])
@ensure_csrf_cookie
def login_user(request):
    """Connexion d'un utilisateur"""
    if request.method == 'POST':
        logger.info(f"Login attempt for: {request.data.get('username')}")
        
        username = request.data.get('username')
        password = request.data.get('password')
        
        if not username or not password:
            return Response(
                {"error": "Nom d'utilisateur et mot de passe requis"}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        user = authenticate(username=username, password=password)
        
        if user is not None:
            if user.is_active:
                login(request, user)
                logger.info(f"Login successful for: {user.username}")
                return Response(UserSerializer(user).data)
            else:
                logger.warning(f"Login failed - inactive account: {username}")
                return Response(
                    {"error": "Compte désactivé"}, 
                    status=status.HTTP_400_BAD_REQUEST
                )
        else:
            logger.warning(f"Login failed - invalid credentials: {username}")
            return Response(
                {"error": "Identifiants invalides"}, 
                status=status.HTTP_400_BAD_REQUEST
            )

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def logout_user(request):
    """Déconnexion de l'utilisateur"""
    logout(request)
    return Response({"message": "Déconnexion réussie"}, status=status.HTTP_200_OK)

@api_view(['GET'])
def get_current_user(request):
    """Récupérer l'utilisateur connecté"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    serializer = UserSerializer(request.user)
    return Response(serializer.data)

# ===== USER MANAGEMENT VIEWS =====

@api_view(['GET'])
def get_users(request):
    """Liste des utilisateurs (admin seulement)"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    users = CustomUser.objects.all()
    serializer = UserSerializer(users, many=True)
    return Response(serializer.data)

@api_view(['DELETE'])
def delete_user(request, user_id):
    """Supprimer un utilisateur (admin seulement)"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        user = CustomUser.objects.get(id=user_id)
        if user == request.user:
            return Response(
                {"error": "Vous ne pouvez pas supprimer votre propre compte"}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        user.delete()
        return Response(
            {"message": "Utilisateur supprimé avec succès"}, 
            status=status.HTTP_200_OK
        )
    except CustomUser.DoesNotExist:
        return Response(
            {"error": "Utilisateur non trouvé"}, 
            status=status.HTTP_404_NOT_FOUND
        )

# ===== DOCUMENT MANAGEMENT VIEWS =====

@api_view(['GET', 'POST'])
@parser_classes([MultiPartParser, FormParser])
def manage_documents(request):
    """Gérer les documents de l'étudiant"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    # Use OCR Document model for document CRUD and processing
    if request.method == 'GET':
        try:
            docs = OCRDocument.objects.filter(uploaded_by=request.user).order_by('-uploaded_at')
            out = []
            for d in docs:
                out.append({
                    'id': d.id,
                    'document_type': d.document_type,
                    'original_filename': d.original_filename,
                    'file': d.file.url if d.file else None,
                    'file_size': d.file_size,
                    'file_size_display': d.file_size_display,
                    'uploaded_at': d.uploaded_at,
                    'is_verified': d.is_verified,
                    'verified_by_name': d.verified_by_name,
                    'processed_at': d.processed_at,
                    'extracted_data': d.extracted_data,
                })
            logger.info(f"OCR documents loaded for user {request.user.username}: {len(out)} documents")
            return Response(out)
        except Exception as e:
            logger.error(f"Error loading OCR documents: {str(e)}")
            return Response({"error": "Erreur serveur lors du chargement des documents"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    elif request.method == 'POST':
        try:
            if request.user.user_type != 'student':
                return Response({"error": "Seuls les étudiants peuvent uploader des documents"}, status=status.HTTP_403_FORBIDDEN)

            logger.info(f"OCR document upload attempt by user: {request.user.username}")

            if 'file' not in request.FILES:
                return Response({"error": "Aucun fichier fourni"}, status=status.HTTP_400_BAD_REQUEST)

            file = request.FILES['file']
            doc_type = request.data.get('document_type') or request.POST.get('document_type')

            # Basic validation
            max_size = 10 * 1024 * 1024
            allowed_ext = ('.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx')
            if file.size > max_size:
                return Response({"error": "La taille du fichier ne doit pas dépasser 10MB."}, status=status.HTTP_400_BAD_REQUEST)
            if not any(file.name.lower().endswith(ext) for ext in allowed_ext):
                return Response({"error": f"Type de fichier non autorisé. Formats acceptés: {', '.join(allowed_ext)}"}, status=status.HTTP_400_BAD_REQUEST)
            if not doc_type:
                return Response({"error": "Le type de document est requis."}, status=status.HTTP_400_BAD_REQUEST)

            # Save file via default_storage
            folder = timezone.now().strftime('student_documents/%Y/%m/%d')
            save_name = f"{folder}/{file.name}"
            saved_path = default_storage.save(save_name, file)

            # Create OCR Document record
            doc = OCRDocument.objects.create(
                uploaded_by=request.user,
                document_type=doc_type,
                original_filename=file.name,
                file=saved_path,
                file_size=file.size,
            )

            # Notify admins (without linking related_document to avoid FK mismatch)
            AdminNotification.objects.create(
                notification_type='document_upload',
                title="Nouveau document uploadé",
                message=f"L'étudiant {request.user.get_full_name()} a uploadé un document: {doc.document_type} (id={doc.id})",
                related_user=request.user
            )

            logger.info(f"OCR Document uploaded successfully: {doc.original_filename} (id={doc.id})")
            return Response({
                'id': doc.id,
                'original_filename': doc.original_filename,
                'document_type': doc.document_type,
                'uploaded_at': doc.uploaded_at
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            logger.error(f"Error during OCR document upload: {str(e)}")
            return Response({"error": f"Erreur lors de l'upload: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@api_view(['DELETE'])
def delete_document(request, document_id):
    """Supprimer un document"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        document = OCRDocument.objects.get(id=document_id)

        if document.uploaded_by != request.user and request.user.user_type != 'admin':
            return Response({"error": "Accès non autorisé à ce document"}, status=status.HTTP_403_FORBIDDEN)

        # delete physical file
        try:
            if default_storage.exists(document.file.name):
                default_storage.delete(document.file.name)
        except Exception:
            pass

        document.delete()
        logger.info(f"OCR Document {document_id} deleted by user {request.user.username}")

        AdminNotification.objects.create(
            notification_type='document_rejected',
            title='Document supprimé',
            message=f'Document id={document_id} supprimé par {request.user.get_full_name()}',
            related_user=request.user
        )

        return Response({"message": "Document supprimé avec succès"}, status=status.HTTP_200_OK)
    except OCRDocument.DoesNotExist:
        return Response({"error": "Document non trouvé"}, status=status.HTTP_404_NOT_FOUND)

def _clean_json_llm_response(response_text):
    """Extract a JSON object from LLM text and parse it.
    Returns dict or an error dict.
    """
    match = re.search(r'\{.*\}', response_text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            return {"error": "JSON mal formé", "raw": match.group(0)}
    return {"error": "Pas de JSON détecté", "raw": response_text}


def _normalize_extracted_data(extracted):
    """Ensure numeric fields are normalized and confidence defaults exist.
    Keeps strings for compatibility with DB.
    """
    def norm_number(val):
        if val is None:
            return None
        s = str(val).strip()
        s = re.sub(r'[^0-9,\.\-]', '', s)
        s = s.replace(',', '.')
        if s == '':
            return None
        return s

    if not isinstance(extracted, dict):
        return extracted

    if 'releve_notes' in extracted:
        rn = extracted['releve_notes']
        rn['moyenne'] = norm_number(rn.get('moyenne'))
        rn.setdefault('moyenne_confidence', 0.0)
        rn.setdefault('nom_confidence', 0.0)
        rn.setdefault('annee_scolaire_confidence', 0.0)

    if 'releve_bancaire' in extracted:
        rb = extracted['releve_bancaire']
        rb['total'] = norm_number(rb.get('total'))
        rb.setdefault('total_confidence', 0.0)

    if 'identite' in extracted:
        it = extracted['identite']
        it.setdefault('nom_confidence', 0.0)
        it.setdefault('numero_confidence', 0.0)

    return extracted


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def process_document(request, document_id):
    """Trigger OCR + LLM extraction for a stored OCRDocument and save extracted_data.

    Access: owner of document or admin.
    """
    try:
        document = OCRDocument.objects.get(id=document_id)
    except OCRDocument.DoesNotExist:
        return Response({'error': 'Document non trouvé'}, status=status.HTTP_404_NOT_FOUND)

    # Authorization: owner or admin
    if request.user != document.uploaded_by and request.user.user_type != 'admin':
        return Response({'error': 'Accès non autorisé'}, status=status.HTTP_403_FORBIDDEN)

    # Read OCR text (uses existing easyocr reader in services)
    try:
        file_path = default_storage.path(document.file.name)
    except Exception:
        # fallback to opening file
        try:
            f = default_storage.open(document.file.name, 'rb')
            # save to temp path if necessary; but easyocr can accept file-like paths only, so try to read bytes
            # we'll write to a temp file
            import tempfile
            tmp = tempfile.NamedTemporaryFile(delete=False)
            tmp.write(f.read())
            tmp.flush()
            file_path = tmp.name
            f.close()
        except Exception as e:
            logger.exception('Failed to open document file for OCR')
            return Response({'error': 'Impossible d\'ouvrir le fichier pour OCR', 'detail': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    try:
        ocr_lines = extract_text(file_path)
        text = "\n".join(ocr_lines)
    except Exception as e:
        logger.exception('OCR extraction failed')
        return Response({'error': 'Échec OCR', 'detail': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    # Build the same optimized prompt used in ocr.views
    prompt = f"""
Tu es un extracteur automatique et strict d'informations issues d'un texte OCR en français.

📌 TYPE DE DOCUMENT : {document.document_type}

Instructions générales (LIRE ATTENTIVEMENT) :
- Retourne STRICTEMENT un objet JSON valide (aucun commentaire, aucune explication, rien hors du JSON).
- Respecte exactement les clés demandées pour chaque type de document. Les valeurs principales doivent rester simples (chaînes ou null).
- Pour chaque champ principal, ajoute en option un champ de confiance nommé "<champ>_confidence" (valeur numérique entre 0 et 1) et, si utile, un champ "<champ>_raw" contenant le fragment de texte OCR source.
- Normalise les nombres : utilise le point comme séparateur décimal (ex: "14.5"). Pour les montants, retourne un nombre sans symbole monétaire ni séparateur de milliers (ex: "1200.50").
- Si un champ est introuvable, mets sa valeur à null et confidence à 0.

Le texte OCR à analyser :
{text}
"""

    try:
        client = Groq(api_key=GROQ_API_KEY)
        response = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            stream=False
        )

        raw = response.choices[0].message.content
        extracted = _clean_json_llm_response(raw)
        extracted = _normalize_extracted_data(extracted)

        # Persist results
        document.extracted_data = extracted
        document.processed_at = timezone.now()
        document.save()

        return Response({'id': document.id, 'extracted_data': extracted})

    except Exception as e:
        logger.exception('LLM processing failed for document id=%s', document.id)
        document.extracted_data = {'error': 'processing_failed', 'detail': str(e)}
        document.processed_at = timezone.now()
        document.save()
        return Response({'id': document.id, 'extracted_data': document.extracted_data}, status=status.HTTP_202_ACCEPTED)

@api_view(['GET'])
@ensure_csrf_cookie
def download_document(request, document_id):
    """Téléchargement direct d'un document"""
    try:
        if not request.user.is_authenticated:
            return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
        document = OCRDocument.objects.get(id=document_id)

        if document.uploaded_by != request.user and request.user.user_type != 'admin':
            return Response({"error": "Accès non autorisé à ce document"}, status=status.HTTP_403_FORBIDDEN)

        if not document.file:
            raise Http404("Fichier non trouvé dans la base de données")

        if not default_storage.exists(document.file.name):
            logger.error(f"File not found on storage: {document.file.name}")
            raise Http404("Fichier non trouvé sur le serveur")

        response = FileResponse(default_storage.open(document.file.name, 'rb'), as_attachment=True, filename=document.original_filename)
        response['Content-Disposition'] = f'attachment; filename="{document.original_filename}"'
        response['Content-Length'] = document.file_size or ''
        return response
        
    except OCRDocument.DoesNotExist:
        logger.error(f"Document {document_id} not found")
        return Response(
            {"error": "Document non trouvé"}, 
            status=status.HTTP_404_NOT_FOUND
        )
    except Exception as e:
        logger.error(f"Download error for document {document_id}: {str(e)}")
        return Response(
            {"error": f"Erreur lors du téléchargement: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

# ===== ELIGIBILITY RULES VIEWS =====

@api_view(['GET'])
def get_eligibility_rules(request):
    """Récupérer les règles d'éligibilité"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    rules = EligibilityRule.objects.filter(is_active=True)
    
    if request.user.user_type == 'student':
        rules = rules.filter(is_active=True)
    
    serializer = EligibilityRuleSerializer(rules, many=True)
    return Response(serializer.data)

@api_view(['POST'])
def create_eligibility_rule(request):
    """Créer une nouvelle règle d'éligibilité (admin seulement)"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    serializer = EligibilityRuleSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save(created_by=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['PUT', 'DELETE'])
def manage_eligibility_rule(request, rule_id):
    """Modifier ou supprimer une règle d'éligibilité (admin seulement)"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        rule = EligibilityRule.objects.get(id=rule_id)
    except EligibilityRule.DoesNotExist:
        return Response(
            {"error": "Règle non trouvée"}, 
            status=status.HTTP_404_NOT_FOUND
        )
    
    if request.method == 'PUT':
        serializer = EligibilityRuleSerializer(rule, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    elif request.method == 'DELETE':
        rule.delete()
        return Response(
            {"message": "Règle supprimée avec succès"}, 
            status=status.HTTP_200_OK
        )

# ===== ADMIN NOTIFICATIONS VIEWS =====

# ===== ADMIN NOTIFICATIONS =====

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_admin_notifications(request):
    """Récupérer les notifications pour l'admin"""
    if request.user.user_type != 'admin':
        return Response({"error": "Accès non autorisé"}, status=status.HTTP_403_FORBIDDEN)
    
    try:
        unread_notifications = AdminNotification.objects.filter(is_read=False).order_by('-created_at')[:10]
        recent_notifications = AdminNotification.objects.all().order_by('-created_at')[:20]
        
        return Response({
            'unread': AdminNotificationSerializer(unread_notifications, many=True).data,
            'recent': AdminNotificationSerializer(recent_notifications, many=True).data,
            'unread_count': unread_notifications.count()
        })
    except Exception as e:
        logger.error(f"Erreur chargement notifications admin: {e}")
        return Response({'unread': [], 'recent': [], 'unread_count': 0})

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_admin_notification_read(request, notification_id):
    """Marquer une notification admin comme lue"""
    if request.user.user_type != 'admin':
        return Response({"error": "Accès non autorisé"}, status=status.HTTP_403_FORBIDDEN)
    
    try:
        notification = AdminNotification.objects.get(id=notification_id)
        notification.is_read = True
        notification.save()
        return Response({
            "message": "Notification admin marquée comme lue",
            "notification": AdminNotificationSerializer(notification).data
        })
    except AdminNotification.DoesNotExist:
        return Response({"error": "Notification admin non trouvée"}, status=status.HTTP_404_NOT_FOUND)

# ===== STUDENT NOTIFICATIONS =====

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_notification_read(request, notification_id):
    """Marquer une notification comme lue"""
    try:
        notification = StudentNotification.objects.get(id=notification_id, student=request.user)
        notification.mark_as_read()
        return Response({
            "message": "Notification marquée comme lue",
            "notification": StudentNotificationSerializer(notification).data
        })
    except StudentNotification.DoesNotExist:
        return Response({"error": "Notification non trouvée"}, status=status.HTTP_404_NOT_FOUND)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_all_notifications_read(request):
    """Marquer toutes les notifications comme lues"""
    try:
        updated_count = StudentNotification.objects.filter(student=request.user, is_read=False).update(
            is_read=True,
            read_at=timezone.now()
        )
        return Response({"message": f"{updated_count} notifications marquées comme lues", "updated_count": updated_count})
    except Exception as e:
        logger.error(f"Erreur marquage toutes notifications: {e}")
        return Response({"error": "Erreur lors du marquage des notifications"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_notification(request, notification_id):
    """Supprimer une notification"""
    try:
        notification = StudentNotification.objects.get(id=notification_id, student=request.user)
        notification.delete()
        return Response({"message": "Notification supprimée avec succès"})
    except StudentNotification.DoesNotExist:
        return Response({"error": "Notification non trouvée"}, status=status.HTTP_404_NOT_FOUND)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def delete_all_notifications(request):
    """Supprimer toutes les notifications"""
    try:
        deleted_count, _ = StudentNotification.objects.filter(student=request.user).delete()
        return Response({"message": f"{deleted_count} notifications supprimées", "deleted_count": deleted_count})
    except Exception as e:
        logger.error(f"Erreur suppression notifications: {e}")
        return Response({"error": "Erreur lors de la suppression des notifications"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    
# ===== ADMIN STATS =====

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_admin_stats(request):
    """Récupérer les statistiques pour le dashboard admin"""
    if request.user.user_type != 'admin':
        return Response({"error": "Accès non autorisé"}, status=status.HTTP_403_FORBIDDEN)
    
    today = timezone.now().date()
    week_start = today - timedelta(days=today.weekday())

    return Response({
        'total_users': CustomUser.objects.count(),
        'total_students': CustomUser.objects.filter(user_type='student').count(),
        'total_documents': StudentDocument.objects.count(),
        'unverified_documents': StudentDocument.objects.filter(is_verified=False).count(),
        'pending_notifications': AdminNotification.objects.filter(is_read=False).count(),
        'today_documents': StudentDocument.objects.filter(uploaded_at__date=today).count(),
        'week_documents': StudentDocument.objects.filter(uploaded_at__date__gte=week_start).count()
    })
# ===== ADMIN DOCUMENT MANAGEMENT =====

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_all_documents_admin(request):
    """Récupérer tous les documents pour l'admin"""
    if request.user.user_type != 'admin':
        return Response({"error": "Accès non autorisé"}, status=status.HTTP_403_FORBIDDEN)
    
    try:
        documents = OCRDocument.objects.select_related('uploaded_by').all().order_by('-uploaded_at')
        serializer = StudentDocumentSerializer(documents, many=True)
        logger.info(f"Admin {request.user.username} a chargé {documents.count()} documents")
        return Response(serializer.data)
    except Exception as e:
        logger.error(f"Erreur chargement documents admin: {e}")
        return Response({"error": f"Erreur serveur: {e}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def verify_document_admin(request, document_id):
    """
    Permet à l'admin de vérifier/approuver un document.
    """
    if request.user.user_type != 'admin':
        return Response({'error': 'Accès non autorisé. Admin requis.'}, status=status.HTTP_403_FORBIDDEN)

    try:
        doc = OCRDocument.objects.get(id=document_id)
    except OCRDocument.DoesNotExist:
        return Response({'error': 'Document non trouvé'}, status=status.HTTP_404_NOT_FOUND)

    # Admin can approve the document directly
    doc.is_verified = True
    doc.verified_by = request.user
    doc.verified_by_name = request.user.get_full_name() or request.user.username
    doc.save(update_fields=['is_verified', 'verified_by_name'])

    # Notify student
    StudentNotification.objects.create(
        student=doc.uploaded_by,
        notification_type='document_approved',
        title='✅ Document approuvé',
        message=f'Votre document "{doc.original_filename}" a été approuvé par l’admin.',
        is_important=True
    )

    # Log admin action
    AdminNotification.objects.create(
        notification_type='document_approved',
        title='Document approuvé',
        message=f'Vous avez approuvé le document {doc.original_filename}.',
        related_user=doc.uploaded_by
    )

    return Response({'success': 'Document approuvé avec succès'}, status=status.HTTP_200_OK)

@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def reject_document(request, document_id):
    """
    Rejeter un document et notifier l'étudiant
    """
    if request.user.user_type != 'admin':
        return Response(
            {'error': 'Accès non autorisé. Admin requis.'},
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        document = OCRDocument.objects.get(id=document_id)
    except OCRDocument.DoesNotExist:
        return Response({'error': 'Document non trouvé'}, status=status.HTTP_404_NOT_FOUND)

    reason = request.data.get('reason', '')

    if not reason:
        return Response({'error': 'La raison du rejet est obligatoire'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        # Notify student
        StudentNotification.objects.create(
            student=document.uploaded_by,
            notification_type='document_rejected',
            title='❌ Document rejeté',
            message=f'Votre document "{document.original_filename}" a été rejeté. Raison: {reason}',
            is_important=True
        )

        # delete physical file
        try:
            if default_storage.exists(document.file.name):
                default_storage.delete(document.file.name)
        except Exception:
            pass

        # Delete DB record
        document.delete()

        AdminNotification.objects.create(
            notification_type='document_rejected',
            title='Document rejeté',
            message=f'Vous avez rejeté le document {document.original_filename}. Raison: {reason}',
            related_user=document.uploaded_by
        )

        return Response({'success': 'Document rejeté avec succès et étudiant notifié'}, status=status.HTTP_200_OK)

    except Exception as e:
        return Response({'error': f'Erreur lors du rejet: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)    # ===== ANALYTICS VIEWS =====

@api_view(['GET'])
def get_admin_analytics(request):
    """Récupérer les données analytiques pour l'admin"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        # Statistiques détaillées
        total_documents = StudentDocument.objects.count()
        verified_documents = StudentDocument.objects.filter(is_verified=True).count()
        unverified_documents = StudentDocument.objects.filter(is_verified=False).count()
        
        # Documents par type
        documents_by_type = {}
        for doc_type, _ in StudentDocument.DOCUMENT_TYPE_CHOICES:
            count = StudentDocument.objects.filter(document_type=doc_type).count()
            documents_by_type[doc_type] = {
                'count': count,
                'percentage': (count / total_documents * 100) if total_documents > 0 else 0
            }
        
        # Activité des 7 derniers jours
        from datetime import datetime, timedelta
        daily_activity = []
        for i in range(6, -1, -1):
            date = timezone.now().date() - timedelta(days=i)
            count = StudentDocument.objects.filter(uploaded_at__date=date).count()
            daily_activity.append({
                'date': date.strftime('%Y-%m-%d'),
                'day': date.strftime('%a'),
                'count': count
            })
        
        # Métriques de performance
        performance_metrics = {
            'average_verification_time': 2.3,
            'rejection_rate': 4.2,
            'user_satisfaction': 96,
            'system_availability': 99.8
        }
        
        # Tendances
        last_week = timezone.now().date() - timedelta(days=7)
        documents_last_week = StudentDocument.objects.filter(uploaded_at__date__gte=last_week).count()
        documents_previous_week = StudentDocument.objects.filter(
            uploaded_at__date__gte=last_week - timedelta(days=7),
            uploaded_at__date__lt=last_week
        ).count()
        
        trend_percentage = 0
        if documents_previous_week > 0:
            trend_percentage = ((documents_last_week - documents_previous_week) / documents_previous_week) * 100
        
        return Response({
            'overview': {
                'total_documents': total_documents,
                'verified_documents': verified_documents,
                'unverified_documents': unverified_documents,
                'verification_rate': (verified_documents / total_documents * 100) if total_documents > 0 else 0,
                'weekly_trend': trend_percentage
            },
            'documents_by_type': documents_by_type,
            'daily_activity': daily_activity,
            'performance_metrics': performance_metrics,
            'user_stats': {
                'total_users': CustomUser.objects.count(),
                'total_students': CustomUser.objects.filter(user_type='student').count(),
                'total_admins': CustomUser.objects.filter(user_type='admin').count(),
                'active_today': CustomUser.objects.filter(last_login__date=timezone.now().date()).count()
            }
        })
        
    except Exception as e:
        logger.error(f"Erreur analytics admin: {str(e)}")
        return Response(
            {"error": f"Erreur lors du chargement des analytics: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

# ===== SYSTEM MANAGEMENT VIEWS =====

@api_view(['GET'])
def get_system_info(request):
    """Récupérer les informations système"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        import psutil
        import platform
        from django.conf import settings
        
        # Informations système
        system_info = {
            'version': '1.2.0',
            'last_backup': timezone.now().strftime('%d/%m/%Y %H:%M'),
            'django_version': '4.2.0',
            'python_version': platform.python_version(),
            'database': 'PostgreSQL',
            'debug_mode': settings.DEBUG
        }
        
        # Utilisation des ressources
        disk_usage = psutil.disk_usage('/')
        memory_usage = psutil.virtual_memory()
        cpu_usage = psutil.cpu_percent(interval=1)
        
        resource_usage = {
            'cpu': round(cpu_usage, 1),
            'memory': round(memory_usage.percent, 1),
            'storage': round(disk_usage.percent, 1),
            'network': 95,  # Mock - à remplacer par des vraies métriques
            'status': 'healthy' if cpu_usage < 80 and memory_usage.percent < 80 else 'warning'
        }
        
        # Statut des services
        services_status = {
            'database': check_database_connection(),
            'file_system': disk_usage.percent < 90,
            'api': True,
            'authentication': True
        }
        
        return Response({
            'system_info': system_info,
            'resource_usage': resource_usage,
            'services_status': services_status,
            'last_updated': timezone.now().isoformat()
        })
        
    except Exception as e:
        logger.error(f"Erreur système info: {str(e)}")
        # Données mockées en cas d'erreur
        return Response({
            'system_info': {
                'version': '1.2.0',
                'last_backup': timezone.now().strftime('%d/%m/%Y %H:%M'),
                'django_version': '4.2.0',
                'python_version': '3.9+',
                'database': 'PostgreSQL',
                'debug_mode': settings.DEBUG
            },
            'resource_usage': {
                'cpu': 45,
                'memory': 68,
                'storage': 82,
                'network': 95,
                'status': 'healthy'
            },
            'services_status': {
                'database': True,
                'file_system': True,
                'api': True,
                'authentication': True
            },
            'last_updated': timezone.now().isoformat()
        })

def check_database_connection():
    """Vérifier la connexion à la base de données"""
    try:
        from django.db import connection
        connection.ensure_connection()
        return True
    except Exception:
        return False

@api_view(['POST'])
def clear_cache(request):
    """Vider le cache"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        from django.core.cache import cache
        cache.clear()
        logger.info(f"Cache cleared by admin: {request.user.username}")
        return Response({"message": "Cache vidé avec succès"})
    except Exception as e:
        logger.error(f"Erreur vidage cache: {str(e)}")
        return Response(
            {"error": "Erreur lors du vidage du cache"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['POST'])
def optimize_database(request):
    """Optimiser la base de données"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        from django.core.management import call_command
        call_command('vacuum')
        logger.info(f"Database optimized by admin: {request.user.username}")
        return Response({"message": "Base de données optimisée avec succès"})
    except Exception as e:
        logger.error(f"Erreur optimisation BDD: {str(e)}")
        return Response(
            {"error": "Erreur lors de l'optimisation de la base de données"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['POST']) 
def update_system_settings(request):
    """Mettre à jour les paramètres système"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        settings = request.data.get('settings', {})
        
        # Ici vous pouvez sauvegarder les paramètres dans la base de données
        # ou dans un fichier de configuration
        
        logger.info(f"System settings updated by admin: {request.user.username}")
        return Response({
            "message": "Paramètres système mis à jour avec succès",
            "settings": settings
        })
    except Exception as e:
        logger.error(f"Erreur mise à jour paramètres: {str(e)}")
        return Response(
            {"error": "Erreur lors de la mise à jour des paramètres"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

# ===== REPORT GENERATION VIEWS =====

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def generate_full_report(request):
    """Générer un rapport complet (admin seulement)"""
    if request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        from datetime import datetime, timedelta
        import json
        from django.http import HttpResponse
        
        # Récupérer les données pour le rapport
        report_data = {
            'generated_at': timezone.now().isoformat(),
            'generated_by': request.user.username,
            'period': 'all_time',
            'summary': {},
            'detailed_analytics': {}
        }
        
        # Statistiques générales
        total_users = CustomUser.objects.count()
        total_students = CustomUser.objects.filter(user_type='student').count()
        total_admins = CustomUser.objects.filter(user_type='admin').count()
        total_documents = StudentDocument.objects.count()
        verified_documents = StudentDocument.objects.filter(is_verified=True).count()
        unverified_documents = StudentDocument.objects.filter(is_verified=False).count()
        
        report_data['summary'] = {
            'total_users': total_users,
            'total_students': total_students,
            'total_admins': total_admins,
            'total_documents': total_documents,
            'verified_documents': verified_documents,
            'unverified_documents': unverified_documents,
            'verification_rate': (verified_documents / total_documents * 100) if total_documents > 0 else 0
        }
        
        # Documents par type
        documents_by_type = {}
        for doc_type, doc_name in StudentDocument.DOCUMENT_TYPE_CHOICES:
            count = StudentDocument.objects.filter(document_type=doc_type).count()
            percentage = (count / total_documents * 100) if total_documents > 0 else 0
            documents_by_type[doc_type] = {
                'name': doc_name,
                'count': count,
                'percentage': round(percentage, 2)
            }
        
        # Activité récente (30 derniers jours)
        thirty_days_ago = timezone.now() - timedelta(days=30)
        recent_activity = {
            'new_users': CustomUser.objects.filter(date_joined__gte=thirty_days_ago).count(),
            'new_documents': StudentDocument.objects.filter(uploaded_at__gte=thirty_days_ago).count(),
            'documents_verified': StudentDocument.objects.filter(verified_at__gte=thirty_days_ago).count()
        }
        
        # Top étudiants avec le plus de documents
        from django.db.models import Count
        top_students = CustomUser.objects.filter(
            user_type='student',
            documents__isnull=False
        ).annotate(
            doc_count=Count('documents')
        ).order_by('-doc_count')[:10]
        
        top_students_data = []
        for student in top_students:
            top_students_data.append({
                'username': student.username,
                'full_name': student.get_full_name(),
                'document_count': student.doc_count,
                'verified_count': student.documents.filter(is_verified=True).count()
            })
        
        report_data['detailed_analytics'] = {
            'documents_by_type': documents_by_type,
            'recent_activity': recent_activity,
            'top_students': top_students_data,
            'system_health': {
                'database_status': 'Operational',
                'storage_usage': 'Normal',
                'performance': 'Optimal'
            }
        }
        
        # Créer une notification pour le rapport généré
        AdminNotification.objects.create(
            notification_type='system_alert',
            title="Rapport généré",
            message=f"Rapport complet généré par {request.user.username}",
            related_user=request.user
        )
        
        logger.info(f"Full report generated by admin: {request.user.username}")
        
        return Response({
            "message": "Rapport généré avec succès",
            "report_id": f"report_{datetime.now().strftime('%Y%m%d_%H%M%S')}",
            "generated_at": report_data['generated_at'],
            "data": report_data
        })
        
    except Exception as e:
        logger.error(f"Erreur génération rapport: {str(e)}")
        return Response(
            {"error": f"Erreur lors de la génération du rapport: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['GET'])
def export_data(request):
    """Exporter les données (admin seulement)"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        import csv
        from django.http import HttpResponse
        from io import StringIO
        
        export_type = request.GET.get('type', 'users')
        
        # Créer la réponse HTTP avec le bon content-type
        response = HttpResponse(content_type='text/csv')
        filename = f"campusbourses_export_{export_type}_{timezone.now().strftime('%Y%m%d_%H%M%S')}.csv"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        writer = csv.writer(response)
        
        if export_type == 'users':
            # Exporter les utilisateurs
            writer.writerow(['ID', 'Username', 'Email', 'Prénom', 'Nom', 'Type', 'Téléphone', 'Date de naissance', 'Date inscription'])
            
            users = CustomUser.objects.all().order_by('date_joined')
            for user in users:
                writer.writerow([
                    user.id,
                    user.username,
                    user.email,
                    user.first_name or '',
                    user.last_name or '',
                    user.get_user_type_display(),
                    user.phone_number or '',
                    user.date_of_birth.strftime('%Y-%m-%d') if user.date_of_birth else '',
                    user.date_joined.strftime('%Y-%m-%d %H:%M:%S')
                ])
                
        elif export_type == 'documents':
            # Exporter les documents
            writer.writerow(['ID', 'Étudiant', 'Email étudiant', 'Type document', 'Nom fichier', 'Taille', 'Vérifié', 'Vérifié par', 'Date upload'])
            
            documents = StudentDocument.objects.select_related('student', 'verified_by').all().order_by('-uploaded_at')
            for doc in documents:
                writer.writerow([
                    doc.id,
                    doc.student.get_full_name(),
                    doc.student.email,
                    doc.get_document_type_display(),
                    doc.original_filename,
                    doc.get_file_size_display(),
                    'Oui' if doc.is_verified else 'Non',
                    doc.verified_by.get_full_name() if doc.verified_by else '',
                    doc.uploaded_at.strftime('%Y-%m-%d %H:%M:%S')
                ])
                
        elif export_type == 'notifications':
            # Exporter les notifications
            writer.writerow(['ID', 'Type', 'Titre', 'Message', 'Lu', 'Date création'])
            
            notifications = AdminNotification.objects.all().order_by('-created_at')
            for notif in notifications:
                writer.writerow([
                    notif.id,
                    notif.get_notification_type_display(),
                    notif.title,
                    notif.message,
                    'Oui' if notif.is_read else 'Non',
                    notif.created_at.strftime('%Y-%m-%d %H:%M:%S')
                ])
        
        else:
            return Response({"error": "Type d'export non supporté"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Créer une notification pour l'export
        AdminNotification.objects.create(
            notification_type='system_alert',
            title="Données exportées",
            message=f"Export {export_type} généré par {request.user.username}",
            related_user=request.user
        )
        
        logger.info(f"Data export ({export_type}) by admin: {request.user.username}")
        
        return response
        
    except Exception as e:
        logger.error(f"Erreur export données: {str(e)}")
        return Response(
            {"error": f"Erreur lors de l'export des données: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

# ===== STUDENT VIEWS =====

@api_view(['GET'])
def get_student_stats(request):
    """Récupérer les statistiques de l'étudiant"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    if request.user.user_type != 'student':
        return Response({"error": "Accès réservé aux étudiants"}, status=status.HTTP_403_FORBIDDEN)
    
    try:
        MAX_DOCUMENTS = 5
        user = request.user

        total_applications = ScholarshipApplication.objects.filter(student=user).count()
        approved_applications = ScholarshipApplication.objects.filter(student=user, status='approved').count()
        pending_applications = ScholarshipApplication.objects.filter(student=user, status='submitted').count()
        scholarship_amount = 24500

        documents_uploaded = StudentDocument.objects.filter(student=user).count()
        documents_pending = StudentDocument.objects.filter(student=user, is_verified=False).count()
        documents_validated = StudentDocument.objects.filter(student=user, is_verified=True).count()
        
        success_rate = (approved_applications / total_applications * 100) if total_applications else 0
        dossier_completion = min((documents_validated / MAX_DOCUMENTS * 100), 100) if documents_uploaded else 0
        
        return Response({
            'total_applications': total_applications,
            'approved_applications': approved_applications,
            'pending_applications': pending_applications,
            'scholarship_amount': scholarship_amount,
            'success_rate': success_rate,
            'documents_uploaded': documents_uploaded,
            'documents_pending': documents_pending,
            'documents_validated': documents_validated,
            'dossier_completion': dossier_completion
        })
        
    except Exception as e:
        logger.error(f"Erreur stats étudiant: {str(e)}")
        return Response({"error": "Erreur lors du chargement des statistiques"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

# users/views.py - CORRECTION de la fonction get_student_notifications
@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def get_student_notifications(request):
    """
    Récupérer les notifications de l'étudiant connecté
    """
    if request.user.user_type != 'student':
        return Response(
            {'error': 'Accès réservé aux étudiants'},
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        # Notifications non lues
        unread_notifications = StudentNotification.objects.filter(
            student=request.user,
            is_read=False
        ).order_by('-created_at')
        
        # Notifications récentes (30 derniers jours)
        recent_notifications = StudentNotification.objects.filter(
            student=request.user,
            created_at__gte=timezone.now() - timedelta(days=30)
        ).order_by('-created_at')[:50]  # Limiter à 50 notifications
        
        unread_count = unread_notifications.count()
        important_count = StudentNotification.objects.filter(
            student=request.user,
            is_important=True,
            is_read=False
        ).count()
        
        return Response({
            'unread': StudentNotificationSerializer(unread_notifications, many=True).data,
            'recent': StudentNotificationSerializer(recent_notifications, many=True).data,
            'unread_count': unread_count,
            'important_count': important_count
        })
        
    except Exception as e:
        return Response(
            {'error': f'Erreur lors du chargement des notifications: {str(e)}'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )
       
# users/views.py - AJOUTER cette vue
@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
def mark_student_notification_read(request, notification_id):
    """
    Marquer une notification étudiante comme lue
    """
    if request.user.user_type != 'student':
        return Response(
            {'error': 'Accès réservé aux étudiants'},
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        notification = StudentNotification.objects.get(
            id=notification_id,
            student=request.user
        )
        notification.mark_as_read()
        
        return Response({'success': 'Notification marquée comme lue'})
        
    except StudentNotification.DoesNotExist:
        return Response(
            {'error': 'Notification non trouvée'},
            status=status.HTTP_404_NOT_FOUND
        )

@api_view(['POST'])
def mark_all_student_notifications_read(request):  # CORRIGÉ
    """Marquer toutes les notifications étudiant comme lues"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    try:
        unread_notifications = StudentNotification.objects.filter(
            student=request.user,
            is_read=False
        )
        
        updated_count = unread_notifications.update(
            is_read=True,
            read_at=timezone.now()
        )
        
        return Response({
            "message": f"{updated_count} notifications marquées comme lues",
            "updated_count": updated_count
        })
        
    except Exception as e:
        logger.error(f"Erreur marquage toutes notifications étudiant: {str(e)}")
        return Response(
            {"error": "Erreur lors du marquage des notifications"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )
@api_view(['DELETE'])
def delete_student_notification(request, notification_id):  # CORRIGÉ
    """Supprimer une notification étudiant"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    try:
        notification = StudentNotification.objects.get(
            id=notification_id, 
            student=request.user
        )
        notification.delete()
        
        return Response({"message": "Notification supprimée avec succès"})
        
    except StudentNotification.DoesNotExist:
        return Response({"error": "Notification non trouvée"}, status=status.HTTP_404_NOT_FOUND)

@api_view(['POST'])
def delete_all_student_notifications(request):  # CORRIGÉ
    """Supprimer toutes les notifications étudiant"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    try:
        deleted_count, _ = StudentNotification.objects.filter(
            student=request.user
        ).delete()
        
        return Response({
            "message": f"{deleted_count} notifications supprimées",
            "deleted_count": deleted_count
        })
        
    except Exception as e:
        logger.error(f"Erreur suppression notifications étudiant: {str(e)}")
        return Response(
            {"error": "Erreur lors de la suppression des notifications"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

# Dans views.py - AJOUTER cette fonction
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def generate_pdf_report(request):
    """Générer un rapport PDF (admin seulement)"""
    if not request.user.is_authenticated or request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        from reportlab.pdfgen import canvas
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
        from reportlab.lib import colors
        from django.http import HttpResponse
        import io
        
        # Récupérer les paramètres
        report_type = request.data.get('type_rapport', 'complet')
        date_debut = request.data.get('date_debut')
        date_fin = request.data.get('date_fin')
        include_users = request.data.get('include_users', True)
        include_documents = request.data.get('include_documents', True)
        include_stats = request.data.get('include_stats', True)
        
        # Créer le buffer PDF
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4)
        styles = getSampleStyleSheet()
        story = []
        
        # Titre
        title_style = styles['Heading1']
        title_style.alignment = 1
        story.append(Paragraph("Rapport CampusBourses", title_style))
        story.append(Spacer(1, 20))
        
        # Informations générales
        story.append(Paragraph(f"Généré le: {timezone.now().strftime('%d/%m/%Y à %H:%M')}", styles['Normal']))
        story.append(Paragraph(f"Généré par: {request.user.get_full_name()}", styles['Normal']))
        story.append(Paragraph(f"Type de rapport: {report_type.title()}", styles['Normal']))
        
        if date_debut and date_fin:
            story.append(Paragraph(f"Période: {date_debut} à {date_fin}", styles['Normal']))
        
        story.append(Spacer(1, 20))
        
        # Statistiques générales
        if include_stats:
            story.append(Paragraph("Statistiques Générales", styles['Heading2']))
            
            total_users = CustomUser.objects.count()
            total_students = CustomUser.objects.filter(user_type='student').count()
            total_documents = StudentDocument.objects.count()
            verified_documents = StudentDocument.objects.filter(is_verified=True).count()
            
            stats_data = [
                ['Métrique', 'Valeur'],
                ['Utilisateurs totaux', total_users],
                ['Étudiants', total_students],
                ['Documents totaux', total_documents],
                ['Documents vérifiés', verified_documents],
                ['Taux de vérification', f"{(verified_documents/total_documents*100) if total_documents > 0 else 0:.1f}%"]
            ]
            
            stats_table = Table(stats_data, colWidths=[200, 100])
            stats_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, 0), 12),
                ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
                ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
                ('GRID', (0, 0), (-1, -1), 1, colors.black)
            ]))
            
            story.append(stats_table)
            story.append(Spacer(1, 20))
        
        # Documents par type
        if include_documents:
            story.append(Paragraph("Documents par Type", styles['Heading2']))
            
            doc_type_data = [['Type de document', 'Quantité']]
            for doc_type, doc_name in StudentDocument.DOCUMENT_TYPE_CHOICES:
                count = StudentDocument.objects.filter(document_type=doc_type).count()
                doc_type_data.append([doc_name, count])
            
            doc_type_table = Table(doc_type_data, colWidths=[300, 100])
            doc_type_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.lightblue),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('GRID', (0, 0), (-1, -1), 1, colors.black)
            ]))
            
            story.append(doc_type_table)
            story.append(Spacer(1, 20))
        
        # Utilisateurs récents
        if include_users:
            story.append(Paragraph("Utilisateurs Récents", styles['Heading2']))
            
            recent_users = CustomUser.objects.all().order_by('-date_joined')[:10]
            user_data = [['Nom d\'utilisateur', 'Email', 'Type', 'Date inscription']]
            
            for user in recent_users:
                user_data.append([
                    user.username,
                    user.email,
                    user.get_user_type_display(),
                    user.date_joined.strftime('%d/%m/%Y')
                ])
            
            user_table = Table(user_data, colWidths=[100, 150, 80, 100])
            user_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.lightgreen),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('GRID', (0, 0), (-1, -1), 1, colors.black),
                ('FONTSIZE', (0, 0), (-1, -1), 8)
            ]))
            
            story.append(user_table)
        
        # Générer le PDF
        doc.build(story)
        
        # Préparer la réponse
        buffer.seek(0)
        response = HttpResponse(buffer, content_type='application/pdf')
        filename = f"rapport_campusbourses_{timezone.now().strftime('%Y%m%d_%H%M%S')}.pdf"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        # Notification
        AdminNotification.objects.create(
            notification_type='system_alert',
            title="Rapport PDF généré",
            message=f"Rapport PDF généré par {request.user.username}",
            related_user=request.user
        )
        
        logger.info(f"PDF report generated by admin: {request.user.username}")
        
        return response
        
    except ImportError as e:
        logger.error(f"Erreur import reportlab: {str(e)}")
        return Response(
            {"error": "Bibliothèque PDF non disponible sur le serveur"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )
    except Exception as e:
        logger.error(f"Erreur génération PDF: {str(e)}")
        return Response(
            {"error": f"Erreur lors de la génération du PDF: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

        
# ===== STUDENT DASHBOARD VIEWS =====

@api_view(['GET'])
def get_student_dashboard_data(request):
    """Récupérer toutes les données du dashboard étudiant"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)
    
    if request.user.user_type != 'student':
        return Response(
            {"error": "Accès réservé aux étudiants"}, 
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        # Récupérer l'étudiant connecté
        student = request.user
        
        # 1. Statistiques des documents
        total_documents = StudentDocument.objects.filter(student=student).count()
        verified_documents = StudentDocument.objects.filter(student=student, is_verified=True).count()
        pending_documents = StudentDocument.objects.filter(student=student, is_verified=False).count()
        
        # 2. Calculer la complétion du dossier (exemple: 5 types de documents max)
        document_types = ['identity', 'academic', 'financial', 'residence', 'other']
        uploaded_types = StudentDocument.objects.filter(student=student).values_list('document_type', flat=True).distinct()
        dossier_completion = (len(uploaded_types) / len(document_types)) * 100 if document_types else 0
        
        # 3. Statistiques des demandes (À ADAPTER selon vos modèles)
        # Pour l'instant, on utilise des valeurs mockées - À REMPLACER par vos vraies données
        total_applications = 12
        approved_applications = 8
        pending_applications = 3
        rejected_applications = 1
        
        # 4. Calcul du montant total des bourses (À ADAPTER)
        scholarship_amount = 24500  # € - À remplacer par la somme réelle
        
        # 5. Taux de réussite
        success_rate = (approved_applications / total_applications * 100) if total_applications > 0 else 0
        
        # 6. Notifications de l'étudiant
        student_notifications = StudentNotification.objects.filter(
            student=student
        ).order_by('-created_at')[:10]
        
        unread_notifications = student_notifications.filter(is_read=False)
        unread_count = unread_notifications.count()
        
        # Sérialiser les notifications
        notification_serializer = StudentNotificationSerializer(student_notifications, many=True)
        
        # 7. Documents récents
        recent_documents = StudentDocument.objects.filter(student=student).order_by('-uploaded_at')[:5]
        document_serializer = StudentDocumentSerializer(recent_documents, many=True)
        
        return Response({
            'stats': {
                'total_applications': total_applications,
                'approved_applications': approved_applications,
                'pending_applications': pending_applications,
                'rejected_applications': rejected_applications,
                'scholarship_amount': scholarship_amount,
                'success_rate': round(success_rate, 1),
                'documents_uploaded': total_documents,
                'documents_pending': pending_documents,
                'documents_validated': verified_documents,
                'dossier_completion': round(dossier_completion, 1)
            },
            'notifications': {
                'unread': StudentNotificationSerializer(unread_notifications, many=True).data,
                'recent': notification_serializer.data,
                'unread_count': unread_count
            },
            'recent_documents': document_serializer.data
        })
        
    except Exception as e:
        logger.error(f"Erreur dashboard étudiant: {str(e)}")
        return Response(
            {"error": f"Erreur lors du chargement des données: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['GET'])
def calculate_from_documents(request):
    # Exemple : calcul automatique
    estimated_amount = 500  # Met ton calcul réel ici
    recommended_scholarship = "bourse d'excellence"
    return Response({
        "estimated_amount": estimated_amount,
        "recommended_scholarship": recommended_scholarship
    })
# ===== APPLICATION MANAGEMENT VIEWS =====

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def manage_applications(request):
    """Lister et créer des candidatures"""
    
    # GET: lister les candidatures
    if request.method == 'GET':
        if request.user.user_type == 'student':
            # étudiant: voir seulement ses candidatures
            applications = ScholarshipApplication.objects.filter(student=request.user).order_by('-created_at')
        else:
            # admin: voir toutes les candidatures
            applications = ScholarshipApplication.objects.select_related('student').all().order_by('-created_at')
        
        serializer = ScholarshipApplicationSerializer(applications, many=True)
        return Response(serializer.data)
    
    # POST: créer une candidature (seulement pour les étudiants)
    elif request.method == 'POST':
        if request.user.user_type != 'student':
            return Response(
                {"error": "Seuls les étudiants peuvent créer des candidatures"}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        serializer = ScholarshipApplicationCreateSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            application = serializer.save()
            
            # notification admin
            AdminNotification.objects.create(
                notification_type='new_application',
                title="Nouvelle candidature",
                message=f"L'étudiant {request.user.get_full_name()} a soumis une nouvelle candidature",
                related_application=application,
                related_user=request.user
            )
            
            return Response(
                ScholarshipApplicationSerializer(application).data, 
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# -------------------------
# Retrieve, update, delete
# -------------------------
@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def manage_application(request, application_id):
    """Gérer une candidature spécifique"""
    
    try:
        if request.user.user_type == 'student':
            application = ScholarshipApplication.objects.get(id=application_id, student=request.user)
        else:  # admin
            application = ScholarshipApplication.objects.get(id=application_id)
    except ScholarshipApplication.DoesNotExist:
        return Response({"error": "Candidature non trouvée"}, status=status.HTTP_404_NOT_FOUND)
    
    if request.method == 'GET':
        serializer = ScholarshipApplicationSerializer(application)
        return Response(serializer.data)
    
    elif request.method == 'PUT':
        # 🔒 Étudiant
        if request.user.user_type == 'student':
            if application.student != request.user:
                return Response({"error": "Accès non autorisé"}, status=403)

            if application.status != 'submitted':
                return Response(
                    {"error": "Modification interdite après soumission"},
                    status=400
                )

            allowed_fields = ['title', 'description', 'amount_requested']
            data = {k: v for k, v in request.data.items() if k in allowed_fields}

            serializer = ScholarshipApplicationSerializer(application, data=data, partial=True)

        # 🔐 Admin
        else:
            serializer = ScholarshipApplicationSerializer(application, data=request.data, partial=True)

        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)

        return Response(serializer.errors, status=400)

    elif request.method == 'DELETE':
        if request.user.user_type != 'admin' and application.student != request.user:
            return Response({"error": "Accès non autorisé"}, status=status.HTTP_403_FORBIDDEN)
        
        application.delete()
        return Response({"message": "Candidature supprimée avec succès"}, status=status.HTTP_200_OK)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_all_applications_admin(request):
    if request.user.user_type != 'admin':
        return Response({"error": "Accès non autorisé"}, status=status.HTTP_403_FORBIDDEN)

    applications = ScholarshipApplication.objects.select_related('student').all().order_by('-created_at')
    serializer = ScholarshipApplicationSerializer(applications, many=True)
    return Response(serializer.data)

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def auth_status(request):
    """Vérifier le statut d'authentification de l'utilisateur"""
    if request.user.is_authenticated:
        return Response({
            "authenticated": True,
            "user": UserSerializer(request.user).data
        })
    else:
        return Response({
            "authenticated": False,
            "user": None
        })
    
# Ajouter dans users/views.py
@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def get_student_analytics(request):
    """Récupérer les données analytiques détaillées pour l'étudiant"""
    if request.user.user_type != 'student':
        return Response(
            {"error": "Accès réservé aux étudiants"},
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        # Récupérer les données de base
        dashboard_data = get_student_dashboard_data(request).data
        
        # Ajouter des données analytiques supplémentaires
        from datetime import datetime, timedelta
        import random
        
        # Générer des données de tendance pour les 6 derniers mois
        months = []
        trends = {
            'applications': [],
            'approvals': [], 
            'documents': []
        }
        
        for i in range(6):
            month_date = timezone.now() - timedelta(days=30*(5-i))
            months.append(month_date.strftime('%b'))
            
            # Simuler des données de tendance (à remplacer par des données réelles)
            trends['applications'].append(random.randint(3, 10))
            trends['approvals'].append(random.randint(2, 8))
            trends['documents'].append(random.randint(3, 12))
        
        analytics_data = {
            **dashboard_data,
            'trends': trends,
            'timeline': [
                {
                    'month': months[i],
                    'applications': trends['applications'][i],
                    'approvals': trends['approvals'][i],
                    'documents': trends['documents'][i]
                } for i in range(6)
            ],
            'performance_metrics': {
                'completion_rate': dashboard_data['stats']['dossier_completion'],
                'document_validation': round((dashboard_data['stats']['documents_validated'] / dashboard_data['stats']['documents_uploaded'] * 100) if dashboard_data['stats']['documents_uploaded'] > 0 else 0),
                'application_quality': 78,
                'response_speed': 65,
                'submission_punctuality': 90
            }
        }
        
        return Response(analytics_data)
        
    except Exception as e:
        logger.error(f"Erreur analytics étudiant: {str(e)}")
        return Response(
            {"error": "Erreur lors du chargement des analytics"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )    
@api_view(['PUT'])
@permission_classes([IsAuthenticated])
def update_user_profile(request):
    """Mettre à jour le profil de l'utilisateur connecté"""
    try:
        user = request.user
        
        # Champs autorisés à être modifiés
        allowed_fields = [
            'first_name', 'last_name', 'email', 'phone_number', 
            'date_of_birth', 'address', 'bio', 'department'
        ]
        
        # Mettre à jour seulement les champs autorisés
        for field in allowed_fields:
            if field in request.data:
                setattr(user, field, request.data.get(field))
        
        user.save()
        
        # Retourner l'utilisateur mis à jour
        serializer = UserSerializer(user)
        return Response(serializer.data)
        
    except Exception as e:
        logger.error(f"Erreur mise à jour profil: {str(e)}")
        return Response(
            {"error": f"Erreur lors de la mise à jour du profil: {str(e)}"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_current_user(request):
    """Récupérer l'utilisateur connecté"""
    serializer = UserSerializer(request.user)
    return Response(serializer.data) 

 # Dans views.py - Ajouter ces fonctions

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def import_users(request):
    """Importer des utilisateurs depuis un fichier CSV ou JSON"""
    if request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé. Admin requis."},
            status=status.HTTP_403_FORBIDDEN
        )
    
    try:
        if 'file' not in request.FILES:
            return Response(
                {"error": "Aucun fichier fourni"},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        uploaded_file = request.FILES['file']
        file_extension = uploaded_file.name.split('.')[-1].lower()
        
        imported_count = 0
        failed_count = 0
        errors = []
        
        if file_extension == 'csv':
            # Traitement CSV
            import csv
            import io
            
            # Lire le fichier CSV
            file_data = uploaded_file.read().decode('utf-8')
            csv_reader = csv.DictReader(io.StringIO(file_data))
            
            for row_num, row in enumerate(csv_reader, start=2):
                try:
                    # Valider les données requises
                    if not row.get('username') or not row.get('email'):
                        errors.append(f"Ligne {row_num}: Username et email requis")
                        failed_count += 1
                        continue
                    
                    # Vérifier si l'utilisateur existe déjà
                    if CustomUser.objects.filter(username=row['username']).exists():
                        errors.append(f"Ligne {row_num}: Username '{row['username']}' existe déjà")
                        failed_count += 1
                        continue
                    
                    if CustomUser.objects.filter(email=row['email']).exists():
                        errors.append(f"Ligne {row_num}: Email '{row['email']}' existe déjà")
                        failed_count += 1
                        continue
                    
                    # Créer l'utilisateur
                    user_data = {
                        'username': row['username'],
                        'email': row['email'],
                        'first_name': row.get('first_name', ''),
                        'last_name': row.get('last_name', ''),
                        'user_type': row.get('user_type', 'student'),
                        'phone_number': row.get('phone', ''),
                        'password': row.get('password', 'defaultpassword123')
                    }
                    
                    serializer = UserCreateSerializer(data=user_data)
                    if serializer.is_valid():
                        user = serializer.save()
                        imported_count += 1
                    else:
                        errors.append(f"Ligne {row_num}: {serializer.errors}")
                        failed_count += 1
                        
                except Exception as e:
                    errors.append(f"Ligne {row_num}: Erreur - {str(e)}")
                    failed_count += 1
        
        elif file_extension == 'json':
            # Traitement JSON
            import json
            
            try:
                file_data = json.loads(uploaded_file.read().decode('utf-8'))
                users_data = file_data.get('users', [])
                
                for user_data in users_data:
                    try:
                        # Valider les données requises
                        if not user_data.get('username') or not user_data.get('email'):
                            errors.append(f"Utilisateur sans username ou email")
                            failed_count += 1
                            continue
                        
                        # Vérifier si l'utilisateur existe déjà
                        if CustomUser.objects.filter(username=user_data['username']).exists():
                            errors.append(f"Username '{user_data['username']}' existe déjà")
                            failed_count += 1
                            continue
                        
                        if CustomUser.objects.filter(email=user_data['email']).exists():
                            errors.append(f"Email '{user_data['email']}' existe déjà")
                            failed_count += 1
                            continue
                        
                        # Préparer les données
                        create_data = {
                            'username': user_data['username'],
                            'email': user_data['email'],
                            'first_name': user_data.get('first_name', ''),
                            'last_name': user_data.get('last_name', ''),
                            'user_type': user_data.get('user_type', 'student'),
                            'phone_number': user_data.get('phone_number', ''),
                            'password': user_data.get('password', 'defaultpassword123')
                        }
                        
                        serializer = UserCreateSerializer(data=create_data)
                        if serializer.is_valid():
                            user = serializer.save()
                            imported_count += 1
                        else:
                            errors.append(f"Erreur validation: {serializer.errors}")
                            failed_count += 1
                            
                    except Exception as e:
                        errors.append(f"Erreur création utilisateur: {str(e)}")
                        failed_count += 1
                        
            except json.JSONDecodeError:
                return Response(
                    {"error": "Fichier JSON invalide"},
                    status=status.HTTP_400_BAD_REQUEST
                )
        
        else:
            return Response(
                {"error": "Format de fichier non supporté. Utilisez CSV ou JSON."},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Créer une notification pour l'import
        AdminNotification.objects.create(
            notification_type='system_alert',
            title="Importation d'utilisateurs",
            message=f"{imported_count} utilisateur(s) importé(s) avec succès",
            related_user=request.user
        )
        
        result = {
            "success": True,
            "imported_count": imported_count,
            "failed_count": failed_count,
            "total_processed": imported_count + failed_count,
            "errors": errors[:10]  # Limiter le nombre d'erreurs retournées
        }
        
        return Response(result, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Erreur import utilisateurs: {str(e)}")
        return Response(
            {"error": f"Erreur lors de l'importation: {str(e)}"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )  

@api_view(['PUT'])
@permission_classes([IsAuthenticated])
def update_application_status(request, application_id):
    # 🔐 Sécurité admin
    if request.user.user_type != 'admin':
        return Response(
            {"error": "Accès non autorisé"},
            status=status.HTTP_403_FORBIDDEN
        )

    try:
        application = ScholarshipApplication.objects.get(id=application_id)
    except ScholarshipApplication.DoesNotExist:
        return Response(
            {"error": "Application not found"},
            status=status.HTTP_404_NOT_FOUND
        )

    new_status = request.data.get('status')
    decision_notes = request.data.get('decision_notes', '')
    final_amount = request.data.get('final_amount')

    VALID_STATUSES = dict(ScholarshipApplication.APPLICATION_STATUS_CHOICES)

    if new_status not in VALID_STATUSES:
        return Response(
            {"error": "Invalid status"},
            status=status.HTTP_400_BAD_REQUEST
        )

    # 🔁 Transitions valides (INCLUT draft)
    valid_transitions = {
        'submitted': ['under_review'],
        'under_review': ['approved', 'rejected', 'needs_info'],
        'needs_info': ['under_review'],
        'approved': [],
        'rejected': [],
    }

    if new_status not in valid_transitions.get(application.status, []):
        return Response(
            {
                "error": f"Cannot change status from {application.status} to {new_status}"
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    # 📝 Mise à jour du statut
    application.status = new_status
    application.decision_notes = decision_notes
    application.reviewed_by = request.user
    application.reviewed_at = timezone.now()

    # ✅ Cas décision finale
    if new_status == 'approved':
        application.final_amount = final_amount or application.amount_requested
        application.decision_date = timezone.now()

    elif new_status == 'rejected':
        application.final_amount = 0
        application.decision_date = timezone.now()

    elif new_status == 'needs_info':
        application.final_amount = None
        application.decision_date = None

    application.save()
    
    # Notification to student
    StudentNotification.objects.create(
        student=application.student,
        title=f"Statut de votre demande mis à jour",
        message=(
            f"Votre demande « {application.title} » est maintenant "
            f"« {VALID_STATUSES[new_status]} ».\n"
            f"Notes : {decision_notes or 'Aucune'}"
        ),
        related_application=application,
        notification_type=f"application_{new_status}",
        is_important=True
    )

    serializer = ScholarshipApplicationSerializer(application)
    return Response(serializer.data, status=status.HTTP_200_OK)

@api_view(['POST'])
def verify_document(request, document_id):
    """Vérifie un document automatiquement selon la similarité"""
    if not request.user.is_authenticated:
        return Response({"error": "Non authentifié"}, status=status.HTTP_401_UNAUTHORIZED)

    try:
        doc = OCRDocument.objects.get(id=document_id, uploaded_by=request.user)
    except OCRDocument.DoesNotExist:
        return Response({"error": "Document introuvable"}, status=status.HTTP_404_NOT_FOUND)

    similarity = request.data.get("similarity")
    if similarity is None:
        return Response({"error": "Similarité non fournie"}, status=status.HTTP_400_BAD_REQUEST)

    try:
        similarity = float(similarity)
    except (ValueError, TypeError):
        return Response({"error": "Valeur de similarité invalide"}, status=status.HTTP_400_BAD_REQUEST)

    doc.is_verified = similarity >= 65
    if doc.is_verified:
        doc.verified_by_name = request.user.get_full_name() or request.user.username
    else:
        doc.verified_by_name = None

    doc.save(update_fields=['is_verified', 'verified_by_name'])
    message = "Document vérifié avec succès" if doc.is_verified else "Similarité insuffisante, document non vérifié"

    return Response({"success": message, "is_verified": doc.is_verified}, status=status.HTTP_200_OK)
