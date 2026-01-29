# ocr/scoring.py
# Scoring and scholarship eligibility logic
# Score = (general_average * coef_avg) + (ects_credits * coef_ects)
# Normalized to /100, then map to scholarship tier

from typing import Dict, Optional


class ScoringConfig:
    """Configurable scoring parameters."""
    
    # Coefficients for weighted scoring
    COEF_GENERAL_AVERAGE = 1.5  # Weight for general_average (/20)
    COEF_ECTS_CREDITS = 0.8    # Weight for ects_credits (/60)
    
    # Scholarship thresholds (based on normalized /100 score)
    THRESHOLD_EXCELLENCE = 75.0
    THRESHOLD_MERIT = 60.0
    THRESHOLD_ENCOURAGEMENT = 45.0
    # < 50: No scholarship


class ScholarshipDecision:
    """Represents scholarship decision for a student."""
    
    TIER_EXCELLENCE = "excellence"
    TIER_MERIT = "merit"
    TIER_ENCOURAGEMENT = "encouragement"
    TIER_NONE = "none"
    
    def __init__(self, score: float, tier: str, reason: str):
        self.score = score
        self.tier = tier
        self.reason = reason
        self.percentage = self._tier_to_percentage()
    
    def _tier_to_percentage(self) -> int:
        if self.tier == self.TIER_EXCELLENCE:
            return 100
        elif self.tier == self.TIER_MERIT:
            return 50
        elif self.tier == self.TIER_ENCOURAGEMENT:
            return 25
        return 0
    
    def to_dict(self) -> dict:
        """Export as dictionary."""
        return {
            "score": round(self.score, 2),
            "tier": self.tier,
            "percentage": self.percentage,
            "reason": self.reason,
        }


def calculate_document_score(
    general_average: Optional[float],
    ects_credits: Optional[int],
) -> float:
    """
    Calculate raw score for a single document based on general_average and ects_credits.
    
    Formula: (general_average * COEF_GENERAL_AVERAGE) + (ects_credits * COEF_ECTS_CREDITS)
    
    Note: This gives a raw weighted sum; normalization to /100 happens in scholarship decision.
    
    Args:
        general_average: /20 score (or None)
        ects_credits: number of credits 0-60 (or None)
    
    Returns:
        Raw weighted score (not normalized).
    """
    score = 0.0
    
    if general_average is not None:
        try:
            avg = float(general_average)
            # Normalize general_average from /20 to contribution: (avg/20) * 20 * coef = avg * coef
            score += avg * ScoringConfig.COEF_GENERAL_AVERAGE
        except (ValueError, TypeError):
            pass
    
    if ects_credits is not None:
        try:
            ects = float(ects_credits)
            # Normalize ects from /60 scale: (ects/60) * 60 * coef = ects * coef
            score += ects * ScoringConfig.COEF_ECTS_CREDITS
        except (ValueError, TypeError):
            pass
    
    return score


def normalize_to_100(raw_score: float) -> float:
    """
    Normalize raw weighted score to /100 scale.
    
    Max raw score:
    - general_average max: 20 * 1.5 = 30
    - ects max: 60 * 0.8 = 48
    - Total max: 78
    
    Therefore: (raw_score / 78) * 100 = normalized_score
    """
    MAX_RAW = 78.0  # 20*1.5 + 60*0.8
    if raw_score <= 0:
        return 0.0
    normalized = (raw_score / MAX_RAW) * 100.0
    return min(normalized, 100.0)  # Cap at 100


def decide_scholarship(
    general_average: Optional[float],
    ects_credits: Optional[int],
) -> ScholarshipDecision:
    """
    Decide scholarship eligibility based on general_average and ects_credits.
    
    Args:
        general_average: /20 score (or None)
        ects_credits: number of credits 0-60 (or None)
    
    Returns:
        ScholarshipDecision object with score, tier, percentage, and reason.
    """
    raw_score = calculate_document_score(general_average, ects_credits)
    normalized_score = normalize_to_100(raw_score)
    
    if normalized_score >= ScoringConfig.THRESHOLD_EXCELLENCE:
        tier = ScholarshipDecision.TIER_EXCELLENCE
        reason = f"Score {normalized_score:.2f}/100 ≥ 75"
    elif normalized_score >= ScoringConfig.THRESHOLD_MERIT:
        tier = ScholarshipDecision.TIER_MERIT
        reason = f"Score {normalized_score:.2f}/100 entre 60 et 75"
    elif normalized_score >= ScoringConfig.THRESHOLD_ENCOURAGEMENT:
        tier = ScholarshipDecision.TIER_ENCOURAGEMENT
        reason = f"Score {normalized_score:.2f}/100 entre 45 et 60"
    else:
        tier = ScholarshipDecision.TIER_NONE
        reason = f"Score {normalized_score:.2f}/100 < 45"
    return ScholarshipDecision(normalized_score, tier, reason)


def score_from_extracted_data(extracted_data: dict) -> Optional[ScholarshipDecision]:
    """
    Calculate scholarship decision from extracted document data (Pydantic output).
    
    Args:
        extracted_data: dict from llm_pipeline (has 'data' key with TranscriptInfo fields)
    
    Returns:
        ScholarshipDecision or None if data is malformed.
    """
    try:
        if not isinstance(extracted_data, dict):
            return None
        
        # Check if it has the structured data
        if "data" in extracted_data:
            data = extracted_data["data"]
            general_average = data.get("general_average")
            ects_credits = data.get("ects_credits")
            
            return decide_scholarship(general_average, ects_credits)
        
        # Fallback: try top-level keys (legacy format)
        general_average = extracted_data.get("general_average")
        ects_credits = extracted_data.get("ects_credits")
        
        if general_average is not None or ects_credits is not None:
            return decide_scholarship(general_average, ects_credits)
        
        return None
    except Exception:
        return None
