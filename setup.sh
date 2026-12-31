#!/bin/bash
# One-step setup: install dependencies and build the scripture database.
set -e
cd "$(dirname "$0")/backend"
npm run setup
echo "Done. Start with: cd backend && npm start"
