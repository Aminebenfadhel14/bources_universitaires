from django.shortcuts import render

# Create your views here.
import json
import os
import re
import logging
from django.shortcuts import render
from django.core.files.storage import default_storage
from .models import NoteEtudiant, SituationFinanciere, Document
from django.http import FileResponse, Http404, JsonResponse
from django.conf import settings
from django.utils import timezone
from .llm_pipeline import extract_structured_data
from .scoring import score_from_extracted_data

logger = logging.getLogger(__name__)

# DRF
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework import status


# Legacy view (kept for backward compatibility, but uses new pipeline)
def upload_and_process(request):
    """Legacy view for direct file upload and processing."""
    context = {}

    if request.method == "POST":
        files = {
            "piece_identite": request.FILES.get("piece_identite"),
            "releve_notes": request.FILES.get("releve_notes"),
            "releve_bancaire": request.FILES.get("releve_bancaire"),
            "justif_domicile": request.FILES.get("justif_domicile"),
            "autre_document": request.FILES.get("autre_document"),
        }

        results = {}

        for key, file in files.items():
            if file:
                file_bytes = file.read()
                extracted = extract_structured_data(file.name, file_bytes, key)
                results[key] = extracted

                # STOCKAGE si notes détectées
                if extracted.get("type") == "academic" and "data" in extracted:
                    data = extracted["data"]
                    NoteEtudiant.objects.create(
                        student_name=data.get("student_name", "Inconnu"),
                        niveau=data.get("academic_year_label"),
                        moyenne=str(data.get("general_average")),
                        annee_scolaire=data.get("school_year"),
                    )

                # STOCKAGE si situation bancaire détectée
                if extracted.get("type") == "financial" and "data" in extracted:
                    data = extracted["data"]
                    SituationFinanciere.objects.create(
                        nom=data.get("account_holder_name"),
                        total=str(data.get("total_balance")),
                    )

        context["results"] = json.dumps(results, indent=2, ensure_ascii=False)

    return render(request, "ocrapp/upload_and_process.html", context)


# ---------------- DRF API VIEWS -----------------
class DocumentsAPIView(APIView):
    # Allow unauthenticated uploads for quick local testing. In production, change back to IsAuthenticated.
    permission_classes = [AllowAny]

    def get(self, request):
        # List documents for the current user
        docs = Document.objects.filter(uploaded_by=request.user)
        out = []
        for d in docs:
            out.append({
                'id': d.id,
                'document_type': d.document_type,
                'original_filename': d.original_filename,
                'file_size_display': d.file_size_display,
                'is_verified': d.is_verified,
                'verified_by_name': d.verified_by_name,
                'uploaded_at': d.uploaded_at.isoformat(),
                'processed_at': d.processed_at.isoformat() if d.processed_at else None,
                'extracted_data': d.extracted_data,
            })
        return Response(out)

    def post(self, request):
        # Handle file upload + OCR + LLM processing (using new LangChain pipeline)
        file = request.FILES.get('file')
        doc_type = request.data.get('document_type')
        if not file or not doc_type:
            return Response({'error': 'file and document_type are required'}, status=status.HTTP_400_BAD_REQUEST)

        if not request.user or not request.user.is_authenticated:
            return Response({'error': 'Authentication required to upload documents'}, status=status.HTTP_401_UNAUTHORIZED)

        # Save file safely under dated folder to avoid collisions
        folder = timezone.now().strftime('student_documents/%Y/%m/%d')
        save_name = f"{folder}/{file.name}"
        try:
            saved_path = default_storage.save(save_name, file)
        except Exception as e:
            logger.exception('Failed to save uploaded file')
            return Response({'error': 'Failed to save file', 'detail': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # create DB record (persist quickly)
        doc = Document.objects.create(
            uploaded_by=request.user if request.user and request.user.is_authenticated else None,
            document_type=doc_type,
            original_filename=file.name,
            file=saved_path,
            file_size=file.size,
        )

        # Try processing; but always keep the DB record even if processing fails
        try:
            # Read the saved file from storage to ensure we get the full bytes
            try:
                with default_storage.open(saved_path, 'rb') as fh:
                    file_bytes = fh.read()
            except Exception:
                # fallback to reading the uploaded file object
                file.seek(0)
                file_bytes = file.read()

            extracted = extract_structured_data(file.name, file_bytes, doc_type)
            doc.extracted_data = extracted
            doc.processed_at = timezone.now()
            doc.save()

            # If LLM extracted academic or financial info, persist into specialized tables too
            if extracted.get("type") == "academic" and "data" in extracted:
                data = extracted["data"]
                NoteEtudiant.objects.create(
                    student_name=data.get("student_name", "Inconnu"),
                    niveau=data.get("academic_year_label"),
                    moyenne=str(data.get("general_average")),
                    annee_scolaire=data.get("school_year"),
                )

            if extracted.get("type") == "financial" and "data" in extracted:
                data = extracted["data"]
                SituationFinanciere.objects.create(
                    nom=data.get("account_holder_name"),
                    total=str(data.get("total_balance")),
                )

            return Response({'id': doc.id, 'extracted_data': doc.extracted_data})
        except Exception as e:
            logger.exception('Processing failed for uploaded document id=%s', doc.id)
            doc.extracted_data = {'error': 'processing_failed', 'detail': str(e)}
            doc.processed_at = timezone.now()
            doc.save()
            return Response({'id': doc.id, 'extracted_data': doc.extracted_data}, status=status.HTTP_202_ACCEPTED)


class DocumentDownloadAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, doc_id):
        try:
            doc = Document.objects.get(id=doc_id, uploaded_by=request.user)
        except Document.DoesNotExist:
            raise Http404

        file_path = default_storage.path(doc.file.name)
        if not default_storage.exists(doc.file.name):
            raise Http404

        response = FileResponse(default_storage.open(doc.file.name, 'rb'))
        response['Content-Disposition'] = f'attachment; filename="{doc.original_filename}"'
        return response


class DocumentDeleteAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, doc_id):
        try:
            doc = Document.objects.get(id=doc_id, uploaded_by=request.user)
        except Document.DoesNotExist:
            return Response({'error': 'Document introuvable'}, status=status.HTTP_404_NOT_FOUND)

        # delete file from storage
        try:
            if default_storage.exists(doc.file.name):
                default_storage.delete(doc.file.name)
        except Exception:
            pass

        doc.delete()
        return Response({'ok': True})


class DocumentScoreAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        # Accept either document id or raw extracted_data + document_type
        doc_id = request.data.get('document_id')
        extracted = request.data.get('extracted_data')
        doc_type = request.data.get('document_type')

        if doc_id:
            try:
                doc = Document.objects.get(id=doc_id, uploaded_by=request.user)
                extracted = doc.extracted_data
                doc_type = doc.document_type
            except Document.DoesNotExist:
                return Response({'error': 'Document introuvable'}, status=status.HTTP_404_NOT_FOUND)

        # Basic scoring logic
        score = None
        details = {}

        try:
            if doc_type == 'academic' and extracted and isinstance(extracted, dict) and 'releve_notes' in extracted:
                moyenne = extracted['releve_notes'].get('moyenne')
                if moyenne:
                    # try to parse number (comma or dot)
                    m = str(moyenne).replace(',', '.').strip()
                    try:
                        mval = float(re.sub(r'[^0-9\.-]', '', m))
                        # assume scale is /20 -> convert to 0-100
                        score = min(100, max(0, int(round((mval / 20.0) * 100))))
                        details['moyenne'] = mval
                    except Exception:
                        score = None

            elif doc_type == 'financial' and extracted and isinstance(extracted, dict) and 'releve_bancaire' in extracted:
                total = extracted['releve_bancaire'].get('total')
                if total:
                    t = str(total)
                    cleaned = re.sub(r'[^0-9\.,]', '', t).replace(',', '.')
                    try:
                        tval = float(cleaned)
                        # higher balance -> lower need score. Map: score = max(0, 100 - (balance/1000)) capped
                        score = int(max(0, min(100, 100 - (tval / 1000))))
                        details['balance'] = tval
                    except Exception:
                        score = None

            else:
                # For other doc types, return a small default score indicating presence
                score = 10 if extracted else 0

            return Response({'score': score, 'details': details})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class DocumentScholarshipAPIView(APIView):
    """Calculate and return scholarship eligibility for a document based on extracted data."""
    
    permission_classes = [IsAuthenticated]

    def get(self, request, doc_id):
        """Get scholarship decision for a document."""
        try:
            doc = Document.objects.get(id=doc_id, uploaded_by=request.user)
        except Document.DoesNotExist:
            return Response({'error': 'Document not found'}, status=status.HTTP_404_NOT_FOUND)

        scholarship_decision = score_from_extracted_data(doc.extracted_data)
        
        if scholarship_decision is None:
            return Response(
                {'error': 'No academic data available for scholarship calculation'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return Response(scholarship_decision.to_dict())

