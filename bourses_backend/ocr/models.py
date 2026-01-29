from django.db import models

# Create your models here.
from django.db import models
from django.conf import settings
from django.utils import timezone
from django.core.validators import FileExtensionValidator
try:
    # Django 3.1+
    from django.db.models import JSONField
except Exception:
    from django.contrib.postgres.fields import JSONField


# TABLE 1 — Academic Notes
class NoteEtudiant(models.Model):
    student_name = models.CharField(max_length=200)
    niveau = models.CharField(
        max_length=50,
        choices=[
            ("bac", "Baccalauréat"),
            ("licence1", "1ère Licence"),
            ("licence2", "2ème Licence"),
            ("licence3", "3ème Licence"),
            ("master1", "1ère Master"),
            ("master2", "2ème Master"),
        ]
    )
    moyenne = models.CharField(max_length=20, null=True, blank=True)
    annee_scolaire = models.CharField(max_length=20, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.student_name} - {self.niveau}"


# TABLE 2 — Financial Situation
class SituationFinanciere(models.Model):
    nom = models.CharField(max_length=200, null=True, blank=True)
    total = models.CharField(max_length=50, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Situation Financière - {self.nom}"


# Generic Document table used by the frontend (one table for all 5 types)
class Document(models.Model):
    DOC_TYPES = [
        ('identity', "Pièce d'identité"),
        ('photo_identity', "Photo d'identité"),
        ('academic', 'Relevé de notes'),
        ('financial', 'Relevé bancaire'),
        ('residence', 'Justificatif de domicile'),
        ('other', 'Autre document'),
    ]

    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    document_type = models.CharField(max_length=20, choices=DOC_TYPES)
    original_filename = models.CharField(max_length=255)
    file = models.FileField(upload_to='student_documents/%Y/%m/%d/', validators=[FileExtensionValidator(['pdf','jpg','jpeg','png','doc','docx'])])
    file_size = models.PositiveIntegerField(null=True, blank=True)
    extracted_data = JSONField(null=True, blank=True)
    is_verified = models.BooleanField(default=False)
    verified_by_name = models.CharField(max_length=200, null=True, blank=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-uploaded_at']

    def __str__(self):
        return f"{self.get_document_type_display()} - {self.original_filename}"

    @property
    def file_size_display(self):
        if not self.file_size:
            return '—'
        size = int(self.file_size)
        if size < 1024:
            return f"{size} B"
        if size < 1024 * 1024:
            return f"{round(size/1024,1)} KB"
        return f"{round(size/(1024*1024),2)} MB"
