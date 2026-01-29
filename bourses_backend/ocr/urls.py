from django.urls import path
from .views import (
    upload_and_process,
    DocumentsAPIView,
    DocumentDownloadAPIView,
    DocumentDeleteAPIView,
    DocumentScoreAPIView,
    DocumentScholarshipAPIView,
)

urlpatterns = [
    # Upload UI
    path('upload/', upload_and_process, name='upload_and_process'),

    # API endpoints used by the frontend
    path('ocr/documents/', DocumentsAPIView.as_view(), name='documents_list_upload'),
    path('ocr/documents/download/<int:doc_id>/', DocumentDownloadAPIView.as_view(), name='documents_download'),
    path('ocr/documents/delete/<int:doc_id>/', DocumentDeleteAPIView.as_view(), name='documents_delete'),
    path('ocr/documents/score/', DocumentScoreAPIView.as_view(), name='documents_score'),
    path('ocr/documents/scholarship/<int:doc_id>/', DocumentScholarshipAPIView.as_view(), name='documents_scholarship'),
]
