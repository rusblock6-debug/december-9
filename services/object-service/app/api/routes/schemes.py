from typing import Any, List
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.scheme import ObjectScheme, Scheme
from app.models.object import ProjectObject
from app.schemas.scheme import (
    SchemeRead, SchemeUpdate,
    SchemeCreate, SchemeUpdatePayload, SchemeListItem, SchemeDetail
)

router = APIRouter()

@router.get("/{object_id}", response_model=SchemeRead)
def get_object_scheme(
    object_id: uuid.UUID,
    db: Session = Depends(get_db)
) -> SchemeRead:
    """Get scheme configuration for an object."""
    scheme = db.scalar(select(ObjectScheme).where(ObjectScheme.object_id == object_id))
    if not scheme:
        # Check if object exists
        obj = db.get(ProjectObject, object_id)
        if not obj:
            raise HTTPException(status_code=404, detail="Object not found")
        # Return empty scheme
        # We return a temporary object structure that conforms to SchemeRead, 
        # but without persisting it yet.
        return SchemeRead(
            id=uuid.uuid4(), 
            object_id=object_id,
            nodes=[],
            edges=[],
            created_at=datetime.now(),
            updated_at=datetime.now()
        )
    return scheme

@router.post("/{object_id}", response_model=SchemeRead)
def save_object_scheme(
    object_id: uuid.UUID,
    payload: SchemeUpdate,
    db: Session = Depends(get_db)
) -> SchemeRead:
    """Create or update scheme configuration (legacy object-bound)."""
    # Verify object exists
    obj = db.get(ProjectObject, object_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Object not found")

    scheme = db.scalar(select(ObjectScheme).where(ObjectScheme.object_id == object_id))
    
    if scheme:
        scheme.nodes = payload.nodes
        scheme.edges = payload.edges
    else:
        scheme = ObjectScheme(
            object_id=object_id,
            nodes=payload.nodes,
            edges=payload.edges
        )
        db.add(scheme)
    
    db.commit()
    db.refresh(scheme)
    return scheme


# New independent scheme routes
@router.get("/", response_model=List[SchemeListItem], tags=["schemes"])
def list_schemes(
    db: Session = Depends(get_db)
) -> List[SchemeListItem]:
    """List all independent schemes."""
    schemes = db.scalars(select(Scheme).order_by(Scheme.name)).all()
    return list(schemes)


@router.post("/", response_model=SchemeDetail, status_code=201, tags=["schemes"])
def create_scheme(
    payload: SchemeCreate,
    db: Session = Depends(get_db)
) -> SchemeDetail:
    """Create a new independent scheme."""
    scheme = Scheme(
        name=payload.name,
        description=payload.description,
        nodes=[],
        edges=[]
    )
    db.add(scheme)
    db.commit()
    db.refresh(scheme)
    return scheme


@router.get("/by-id/{scheme_id}", response_model=SchemeDetail, tags=["schemes"])
def get_scheme(
    scheme_id: uuid.UUID,
    db: Session = Depends(get_db)
) -> SchemeDetail:
    """Get a specific scheme by ID."""
    scheme = db.get(Scheme, scheme_id)
    if not scheme:
        raise HTTPException(status_code=404, detail="Scheme not found")
    return scheme


@router.patch("/by-id/{scheme_id}", response_model=SchemeDetail, tags=["schemes"])
def update_scheme(
    scheme_id: uuid.UUID,
    payload: SchemeUpdatePayload,
    db: Session = Depends(get_db)
) -> SchemeDetail:
    """Update an existing scheme."""
    scheme = db.get(Scheme, scheme_id)
    if not scheme:
        raise HTTPException(status_code=404, detail="Scheme not found")
    
    # Update fields if provided
    if payload.name is not None:
        scheme.name = payload.name
    if payload.description is not None:
        scheme.description = payload.description
    if payload.nodes is not None:
        scheme.nodes = payload.nodes
    if payload.edges is not None:
        scheme.edges = payload.edges
    
    db.commit()
    db.refresh(scheme)
    return scheme


@router.delete("/by-id/{scheme_id}", status_code=204, tags=["schemes"])
def delete_scheme(
    scheme_id: uuid.UUID,
    db: Session = Depends(get_db)
) -> None:
    """Delete a scheme."""
    scheme = db.get(Scheme, scheme_id)
    if not scheme:
        raise HTTPException(status_code=404, detail="Scheme not found")
    
    db.delete(scheme)
    db.commit()
    return None

