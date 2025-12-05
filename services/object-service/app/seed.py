"""Seed initial surfaces for demo dashboard.

Mock object data has been removed - use Excel import instead.
"""

from __future__ import annotations

import uuid

from app.db.session import SessionLocal
from app.models import DashboardSurface
from app.models.enums import MapAssetType


SURFACE_DEFINITIONS = [
    {
        "id": uuid.UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
        "level": 0,
        "name": "Карта ВГОК",
        "asset_uri": "/assets/maps/vgok-general-map.png",
        "asset_type": MapAssetType.RASTER,
        "width": 799.0,
        "height": 1200.0,
        "attributes": {"description": "Схема Волковского ГОКа", "isDefaultDashboard": True},
    },
    {
        "id": uuid.UUID("cccccccc-cccc-cccc-cccc-cccccccccccc"),
        "level": 0,
        "name": "Карта ОФ",
        "asset_uri": "/assets/maps/of-map.png",
        "asset_type": MapAssetType.RASTER,
        "width": 947.0,
        "height": 1314.0,
        "attributes": {"description": "Схема обогатительной фабрики"},
    },
]


def run_seed() -> None:
    """Seed only the base surfaces - objects/tasks come from Excel import."""
    session = SessionLocal()
    try:
        for surface_def in SURFACE_DEFINITIONS:
            existing_surface = session.get(DashboardSurface, surface_def["id"])
            if existing_surface is None:
                surface = DashboardSurface(
                    id=surface_def["id"],
                    level=surface_def["level"],
                    name=surface_def["name"],
                    asset_type=surface_def["asset_type"],
                    asset_uri=surface_def["asset_uri"],
                    thumbnail_uri=None,
                    width=surface_def["width"],
                    height=surface_def["height"],
                    attributes=surface_def["attributes"],
                )
                session.add(surface)
                session.commit()
                print(f"Surface '{surface_def['name']}' seeded successfully")
            else:
                # Update existing surface with current definition
                existing_surface.level = surface_def["level"]
                existing_surface.name = surface_def["name"]
                existing_surface.asset_type = surface_def["asset_type"]
                existing_surface.asset_uri = surface_def["asset_uri"]
                existing_surface.width = surface_def["width"]
                existing_surface.height = surface_def["height"]
                # Merge attributes to preserve user settings like timezone
                existing_surface.attributes = {
                    **(existing_surface.attributes or {}),
                    **surface_def["attributes"],
                }
                session.commit()
                print(f"Surface '{surface_def['name']}' updated successfully")
    finally:
        session.close()


if __name__ == "__main__":
    run_seed()

