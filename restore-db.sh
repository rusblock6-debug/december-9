#!/bin/bash

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

BACKUP_DIR="./backups"

# Find the latest backup or use provided argument
if [ -n "$1" ]; then
    BACKUP_FILE="$1"
else
    # Find latest full backup
    BACKUP_FILE=$(ls -t "$BACKUP_DIR"/full_backup_*.sql 2>/dev/null | head -n1)
fi

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
    echo -e "${RED}Error: No backup file found${NC}"
    echo "Usage: $0 [path/to/backup.sql]"
    echo "Or place backup files in $BACKUP_DIR/"
    exit 1
fi

echo -e "${YELLOW}=== Restoring PostgreSQL from $BACKUP_FILE ===${NC}"

# Check if postgres container is running
if ! docker ps --format '{{.Names}}' | grep -q "dashboard-postgres"; then
    echo -e "${GREEN}[1/3] Starting PostgreSQL container...${NC}"
    docker compose up -d postgres
    
    echo -e "${GREEN}[2/3] Waiting for PostgreSQL to be ready...${NC}"
    until docker exec dashboard-postgres pg_isready -U postgres > /dev/null 2>&1; do
        echo "Waiting..."
        sleep 2
    done
else
    echo -e "${GREEN}[1/3] PostgreSQL container already running${NC}"
    echo -e "${GREEN}[2/3] Skipping wait...${NC}"
fi

echo -e "${GREEN}[3/3] Restoring database...${NC}"

# Terminate all connections and drop databases
# Using WITH (FORCE) for PostgreSQL 13+ to forcefully disconnect users
docker exec dashboard-postgres psql -U postgres -c "
SELECT pg_terminate_backend(pid) 
FROM pg_stat_activity 
WHERE datname IN ('auth_db', 'object_db') AND pid <> pg_backend_pid();
" 2>/dev/null || true

docker exec dashboard-postgres psql -U postgres -c "DROP DATABASE IF EXISTS auth_db WITH (FORCE);" 2>/dev/null || true
docker exec dashboard-postgres psql -U postgres -c "DROP DATABASE IF EXISTS object_db WITH (FORCE);" 2>/dev/null || true

# Restore from full backup
docker exec -i dashboard-postgres psql -U postgres < "$BACKUP_FILE"

echo ""
echo -e "${GREEN}=== Restore complete! ===${NC}"
echo -e "You can now start other services: ${YELLOW}docker compose up -d${NC}"

