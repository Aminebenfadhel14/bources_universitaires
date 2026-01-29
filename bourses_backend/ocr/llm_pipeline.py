# ocr/llm_pipeline.py
# Pipeline OCR -> Groq LLM (via LangChain) -> Pydantic -> JSON
# Multi-fichiers : PDF + images (JPEG/PNG)
# OCR fait UNIQUEMENT avec EasyOCR

import io
import json
import os
from typing import Optional

from pydantic import BaseModel, Field, conint, confloat

from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import PydanticOutputParser

import easyocr
import numpy as np
from PIL import Image


# ========================================
# Pydantic Models for Extraction
# ========================================

class TranscriptInfo(BaseModel):
    """Structured extraction result from a transcript/academic record."""
    
    student_name: str = Field(
        ...,
        description="Nom complet de l'étudiant tel qu'il apparaît sur le relevé de notes."
    )
    academic_year_label: str = Field(
        ...,
        description='Intitulé de l\'année académique, ex: "1ère année préparatoire", "3ème licence"'
    )
    ects_credits: conint(ge=0, le=60) = Field(
        ...,
        description="Nombre total de crédits ECTS validés, au maximum 60."
    )
    general_average: confloat(ge=0.0, le=20.0) = Field(
        ...,
        description="Moyenne générale sur 20."
    )
    school_year: str = Field(
        ...,
        description='Année scolaire au format "AAAA-AAAA", ex: "2023-2024".'
    )


# NOTE: Financial and Identity extraction removed — we only keep transcript extraction


# ========================================
# EasyOCR Setup (cached)
# ========================================

_ocr_reader = None

def get_ocr_reader():
    """Get or create EasyOCR reader (cached in module)."""
    global _ocr_reader
    if _ocr_reader is None:
        _ocr_reader = easyocr.Reader(["fr", "en"], gpu=False)
    return _ocr_reader


# ========================================
# OCR Functions (Images only - JPEG/PNG)
# ========================================

def extract_text_from_image(file_bytes: bytes) -> str:
    """Apply EasyOCR on JPEG/PNG image.
    
    Args:
        file_bytes: Raw image bytes
    
    Returns:
        Extracted text from image via OCR
    """
    try:
        reader = get_ocr_reader()
        # Create BytesIO stream and seek to beginning to ensure it's readable
        image_stream = io.BytesIO(file_bytes)
        image_stream.seek(0)
        
        # Open image from stream
        img = Image.open(image_stream).convert("RGB")
        img_np = np.array(img)
        
        # Extract text via OCR
        lines = reader.readtext(img_np, detail=0)
        return "\n".join(lines)
    except Exception as e:
        raise RuntimeError(f"Image OCR extraction failed: {str(e)}")


def extract_text_from_file(file_name: str, file_bytes: bytes) -> str:
    """Route to the appropriate OCR function based on file extension.
    
    Supports: JPG, JPEG, PNG only (PDF support removed).
    """
    ext = file_name.lower().split(".")[-1]

    if ext in ["jpg", "jpeg", "png"]:
        return extract_text_from_image(file_bytes)
    else:
        return ""


# ========================================
# LangChain + Groq Extraction Chains
# ========================================

_transcript_chain = None


def _get_transcript_chain():
    """Build and cache LangChain chain for transcript extraction."""
    global _transcript_chain
    if _transcript_chain is not None:
        return _transcript_chain

    llm = ChatGroq(
        model="openai/gpt-oss-120b",
        temperature=0,
        max_retries=2,
        api_key=os.environ.get("GROQ_API_KEY"),
    )

    parser = PydanticOutputParser(pydantic_object=TranscriptInfo)

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                """Tu es un assistant qui extrait des informations structurées à partir de relevés de notes d'étudiants.
Tu reçois le texte OCR complet d'un relevé de notes français ou francophone.

Tu dois retourner UNIQUEMENT un objet JSON qui respecte STRICTEMENT le schéma suivant :
{format_instructions}

Règles :
- "student_name" : nom complet tel qu'il apparaît sur le relevé.
- "academic_year_label" : intitulé de l'année académique.
- "ects_credits" : nombre total de crédits ECTS validés (max 60).
- "general_average" : moyenne sur 20.
- "school_year" : année scolaire au format "AAAA-AAAA".
Si une info manque, inférer du mieux possible ou utiliser une valeur raisonnable (ex: 0 pour crédits)."""
            ),
            (
                "human",
                """Texte OCR du relevé de notes :
--------------------
{transcript_text}
--------------------""",
            ),
        ]
    ).partial(format_instructions=parser.get_format_instructions())

    _transcript_chain = prompt | llm | parser
    return _transcript_chain


# ========================================
# Main Extraction Function
# ========================================

def extract_structured_data(
    file_name: str,
    file_bytes: bytes,
    doc_type: str,
) -> dict:
    """
    Main entry point: extract text via OCR, then parse via appropriate LLM chain.

    Args:
        file_name: original filename (with extension)
        file_bytes: file contents (bytes)
        doc_type: document type ("academic", "financial", "identity", etc.)

    Returns:
        Dictionary with extracted structured data or error info.
    """
    try:
        # Step 1: OCR
        ocr_text = extract_text_from_file(file_name, file_bytes)
        if not ocr_text.strip():
            return {
                "error": "No OCR text extracted",
                "detail": "File format not supported or OCR failed",
            }

        # Step 2: Only support transcript/academic documents
        if doc_type in ["academic", "releve_notes", "transcript"]:
            chain = _get_transcript_chain()
            result = chain.invoke({"transcript_text": ocr_text})
            return {
                "type": "academic",
                "data": result.model_dump(),
                "ocr_text_sample": ocr_text[:500],
            }

        return {
            "error": "Unsupported document type",
            "detail": "This extraction endpoint only supports academic/transcript images",
        }

    except Exception as e:
        return {
            "error": "Extraction failed",
            "detail": str(e),
        }
