#!/bin/bash

# Build script for Local AI Quick Actions Chrome Extension

echo "Building Local AI Quick Actions..."

# Clean previous build
echo "Cleaning previous build..."
rm -rf dist
mkdir -p dist

# Compile TypeScript
echo "Compiling TypeScript..."
npx tsc

if [ $? -ne 0 ]; then
    echo "TypeScript compilation failed!"
    exit 1
fi

# Copy static files
echo "Copying static files..."
cp manifest.json dist/
cp *.html dist/
cp -r styles dist/

# Create dist directory structure if needed
mkdir -p dist/styles

echo "Build completed successfully!"
echo "Extension files are in the 'dist' directory"
echo ""
echo "To install the extension:"
echo "1. Open Chrome and go to chrome://extensions/"
echo "2. Enable 'Developer mode'"
echo "3. Click 'Load unpacked' and select the 'dist' folder"