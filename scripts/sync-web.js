#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');

// Only bundle public end-user assets into the mobile app (admin panel & old APK excluded!)
const PUBLIC_FILES = [
    'index.html',
    'style.css',
    'mobile-bridge.js',
    'api-client.js',
    'ads.js',
    'script.js',
    'manifest.json',
    'service-worker.js',
    'icon.png',
    'logo.png'
];

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });

for (const file of PUBLIC_FILES) {
    const src = path.join(ROOT, file);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(WWW, file));
    }
}

console.log(`[sync-web] Copied ${PUBLIC_FILES.length} public assets to www/`);
