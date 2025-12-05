#!/bin/bash

set -e

# Configuration (same as deploy.sh)
HOST="10.100.109.30"
USER="root"
KEY_PATH="$HOME/.ssh/nir"
REMOTE_DIR="~/test-dashboard"

# Local backup directory
BACKUP_DIR="./backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Check if key exists
if [ ! -f "$KEY_PATH" ]; then
    echo -e "${RED}Error: SSH key not found at $KEY_PATH${NC}"
    exit 1
fi

# Create backup directory
mkdir -p "$BACKUP_DIR"

echo -e "${YELLOW}=== Backing up PostgreSQL from $USER@$HOST ===${NC}"

# Backup all databases
echo -e "${GREEN}[1/3] Creating full database dump (all databases)...${NC}"
ssh -i "$KEY_PATH" "$USER@$HOST" \
    "cd $REMOTE_DIR && docker exec dashboard-postgres pg_dumpall -U postgres" \
    > "$BACKUP_DIR/full_backup_${TIMESTAMP}.sql"

echo -e "${GREEN}[2/3] Creating individual database dumps...${NC}"

# Backup auth_db
ssh -i "$KEY_PATH" "$USER@$HOST" \
    "cd $REMOTE_DIR && docker exec dashboard-postgres pg_dump -U postgres auth_db" \
    > "$BACKUP_DIR/auth_db_${TIMESTAMP}.sql"

# Backup object_db
ssh -i "$KEY_PATH" "$USER@$HOST" \
    "cd $REMOTE_DIR && docker exec dashboard-postgres pg_dump -U postgres object_db" \
    > "$BACKUP_DIR/object_db_${TIMESTAMP}.sql"

echo -e "${GREEN}[3/3] Creating compressed archive...${NC}"
tar -czf "$BACKUP_DIR/backup_${TIMESTAMP}.tar.gz" \
    -C "$BACKUP_DIR" \
    "full_backup_${TIMESTAMP}.sql" \
    "auth_db_${TIMESTAMP}.sql" \
    "object_db_${TIMESTAMP}.sql"

# Calculate sizes
ARCHIVE_SIZE=$(du -h "$BACKUP_DIR/backup_${TIMESTAMP}.tar.gz" | cut -f1)

echo ""
echo -e "${GREEN}=== Backup complete! ===${NC}"
echo -e "Backup files created in ${YELLOW}$BACKUP_DIR/${NC}:"
echo -e "  - full_backup_${TIMESTAMP}.sql (all databases + roles)"
echo -e "  - auth_db_${TIMESTAMP}.sql"
echo -e "  - object_db_${TIMESTAMP}.sql"
echo -e "  - backup_${TIMESTAMP}.tar.gz ($ARCHIVE_SIZE compressed)"
echo ""
echo -e "${YELLOW}To restore locally:${NC}"
echo -e "  1. Start local postgres: docker compose up -d postgres"
echo -e "  2. Wait for postgres to be ready"
echo -e "  3. Restore: docker exec -i dashboard-postgres psql -U postgres < $BACKUP_DIR/full_backup_${TIMESTAMP}.sql"


