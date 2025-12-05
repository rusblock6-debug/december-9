"""
Data migration service for migrating object-bound schemes to independent schemes.
"""
import logging
from typing import Dict
from uuid import UUID
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.scheme import ObjectScheme, Scheme
from app.models.object import ProjectObject

logger = logging.getLogger(__name__)


def migrate_object_schemes_to_schemes(db: Session) -> Dict[str, any]:
    """
    Migrate existing ObjectScheme records to independent Scheme records.
    
    This migration:
    1. Checks if schemes table is empty and object_schemes has data
    2. Creates a new Scheme for each ObjectScheme, using the object's name
    3. Returns a mapping of old object_id to new scheme_id
    
    Returns:
        Dict with migration results including:
        - migrated_count: number of schemes migrated
        - mapping: dict mapping object_id (str) -> scheme_id (str)
    """
    try:
        # Check if schemes table is already populated
        existing_schemes_count = db.scalar(select(func.count()).select_from(Scheme))
        if existing_schemes_count > 0:
            logger.info(f"Schemes table already contains {existing_schemes_count} records. Skipping migration.")
            return {"migrated_count": 0, "mapping": {}, "skipped": True}
        
        # Get all object schemes
        object_schemes = db.scalars(select(ObjectScheme)).all()
        
        if not object_schemes:
            logger.info("No object schemes to migrate.")
            return {"migrated_count": 0, "mapping": {}, "skipped": False}
        
        logger.info(f"Found {len(object_schemes)} object schemes to migrate.")
        
        mapping = {}
        migrated_count = 0
        
        for obj_scheme in object_schemes:
            try:
                # Get the associated object to use its name
                project_obj = db.get(ProjectObject, obj_scheme.object_id)
                
                if not project_obj:
                    logger.warning(f"Object {obj_scheme.object_id} not found for scheme {obj_scheme.id}. Skipping.")
                    continue
                
                # Create new independent scheme
                new_scheme = Scheme(
                    name=project_obj.name,
                    description=f"Migrated from object-bound scheme for {project_obj.name}",
                    nodes=obj_scheme.nodes,
                    edges=obj_scheme.edges
                )
                
                db.add(new_scheme)
                db.flush()  # Flush to get the ID
                
                # Store mapping
                mapping[str(obj_scheme.object_id)] = str(new_scheme.id)
                migrated_count += 1
                
                logger.info(f"Migrated scheme for object '{project_obj.name}' (ID: {obj_scheme.object_id}) -> Scheme ID: {new_scheme.id}")
                
            except Exception as e:
                logger.error(f"Failed to migrate scheme {obj_scheme.id}: {e}")
                continue
        
        # Commit all migrations
        db.commit()
        
        logger.info(f"Successfully migrated {migrated_count} schemes.")
        
        return {
            "migrated_count": migrated_count,
            "mapping": mapping,
            "skipped": False
        }
        
    except Exception as e:
        logger.error(f"Error during scheme migration: {e}")
        db.rollback()
        raise


def run_migration(db: Session) -> Dict[str, any]:
    """
    Run the complete migration process.
    
    This is the main entry point for the migration.
    """
    logger.info("Starting scheme migration process...")
    
    try:
        result = migrate_object_schemes_to_schemes(db)
        
        if result["skipped"]:
            logger.info("Migration skipped - schemes already exist.")
        else:
            logger.info(f"Migration completed. Migrated {result['migrated_count']} schemes.")
            if result["mapping"]:
                logger.info("Migration mapping (object_id -> scheme_id):")
                for obj_id, scheme_id in result["mapping"].items():
                    logger.info(f"  {obj_id} -> {scheme_id}")
        
        return result
        
    except Exception as e:
        logger.error(f"Migration failed: {e}")
        raise

