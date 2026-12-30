"""Portfolio health score: composite score based on diversification, drift, tax efficiency."""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.services.drift import calculate_drift
from app.services.consolidation import get_consolidated_positions, detect_overlaps


@dataclass
class HealthScore:
    overall_score: int  # 0-100
    diversification_score: int
    drift_score: int
    concentration_score: int
    overlap_score: int
    details: list[dict]


async def calculate_health_score(user_id, db: AsyncSession) -> HealthScore:
    details = []

    # 1. Diversification (25 points)
    positions = await get_consolidated_positions(user_id, db)
    num_positions = len(positions)
    if num_positions == 0:
        return HealthScore(0, 0, 0, 0, 0, [{"check": "No holdings found"}])

    if num_positions >= 15:
        diversification_score = 25
    elif num_positions >= 10:
        diversification_score = 20
    elif num_positions >= 5:
        diversification_score = 15
    else:
        diversification_score = 5
    details.append({"check": "diversification", "score": diversification_score, "note": f"{num_positions} positions"})

    # 2. Drift from target (25 points)
    drift_report = await calculate_drift(user_id, db)
    if drift_report.max_drift == 0:
        drift_score = 25  # No target set or perfectly balanced
    elif drift_report.max_drift < 0.03:
        drift_score = 25
    elif drift_report.max_drift < 0.05:
        drift_score = 20
    elif drift_report.max_drift < 0.10:
        drift_score = 10
    else:
        drift_score = 5
    details.append({"check": "drift", "score": drift_score, "note": f"Max drift: {drift_report.max_drift*100:.1f}%"})

    # 3. Concentration risk (25 points)
    if positions:
        max_weight = max(p.weight_pct for p in positions)
        if max_weight < 0.10:
            concentration_score = 25
        elif max_weight < 0.20:
            concentration_score = 20
        elif max_weight < 0.30:
            concentration_score = 15
        else:
            concentration_score = 5
        details.append({"check": "concentration", "score": concentration_score, "note": f"Largest position: {max_weight*100:.1f}%"})
    else:
        concentration_score = 0

    # 4. Overlap / account complexity (25 points)
    overlaps = await detect_overlaps(user_id, db)
    overlap_count = len(overlaps)
    if overlap_count == 0:
        overlap_score = 25
    elif overlap_count <= 2:
        overlap_score = 20
    elif overlap_count <= 5:
        overlap_score = 15
    else:
        overlap_score = 5
    details.append({"check": "overlap", "score": overlap_score, "note": f"{overlap_count} overlapping positions"})

    overall = diversification_score + drift_score + concentration_score + overlap_score

    return HealthScore(
        overall_score=overall,
        diversification_score=diversification_score,
        drift_score=drift_score,
        concentration_score=concentration_score,
        overlap_score=overlap_score,
        details=details,
    )
