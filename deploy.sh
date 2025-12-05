#!/bin/bash

set -e  # Exit on error

# Configuration
HOST="10.100.109.30"
USER="root"
KEY_PATH="$HOME/.ssh/nir"
REMOTE_DIR="~/test-dashboard2"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if key exists
if [ ! -f "$KEY_PATH" ]; then
    echo -e "${RED}Error: SSH key not found at $KEY_PATH${NC}"
    exit 1
fi

echo -e "${YELLOW}=== Deploying to $USER@$HOST:$REMOTE_DIR ===${NC}"

# Step 1: Sync files with --delete to remove stale files
echo -e "${GREEN}[1/3] Syncing files...${NC}"
rsync -avzP \
    --delete \
    --delete-excluded \
    --checksum \
    --exclude '.git/' \
    --exclude 'node_modules/' \
    --exclude 'dist/' \
    --exclude '__pycache__/' \
    --exclude '*.pyc' \
    --exclude '.DS_Store' \
    --exclude '.env' \
    --exclude 'venv/' \
    --exclude '.venv/' \
    --exclude '*.egg-info/' \
    --exclude '.mypy_cache/' \
    --exclude '.pytest_cache/' \
    --exclude '.cursor/' \
    --exclude 'package-lock.json' \
    --exclude 'infrastructure/postgres/data/' \
    -e "ssh -i $KEY_PATH" \
    ./ \
    "$USER@$HOST:$REMOTE_DIR"

echo -e "${GREEN}[2/3] Files synced successfully!${NC}"

# Step 2: Rebuild and restart containers on remote
echo -e "${GREEN}[3/3] Rebuilding Docker containers (no cache)...${NC}"
ssh -i "$KEY_PATH" "$USER@$HOST" "cd $REMOTE_DIR && docker compose build && docker compose up -d"

echo ""
echo -e "${GREEN}=== Deployment complete! ===${NC}"
echo -e "Services should be available at:"
echo -e "  - Frontend: http://$HOST:5173"
echo -e "  - Gateway:  http://$HOST:8080"
