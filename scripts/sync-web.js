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
    'studio-hub.js',
    'api-client.js',
    'ads.js',
    'script.js',
    'manifest.json',
    'service-worker.js',
    'icon.png',
    'logo.png'
];

function loadLocalEnv() {
    const envPath = path.join(ROOT, '.env');
    const out = {};
    if (!fs.existsSync(envPath)) return out;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq > 0) {
            const k = trimmed.slice(0, eq).trim();
            const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
            out[k] = v;
        }
    }
    return out;
}

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });

for (const file of PUBLIC_FILES) {
    const src = path.join(ROOT, file);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(WWW, file));
    }
}

// Inject Studio Hub env at build time without committing secrets to git
const localEnv = loadLocalEnv();
const hubEnv = {
    baseUrl: process.env.STUDIO_HUB_BASE_URL || localEnv.STUDIO_HUB_BASE_URL || 'https://studio.msafakkus.workers.dev',
    projectSlug: process.env.STUDIO_HUB_PROJECT_SLUG || localEnv.STUDIO_HUB_PROJECT_SLUG || 'okey-101',
    packageId: process.env.STUDIO_HUB_PACKAGE_ID || localEnv.STUDIO_HUB_PACKAGE_ID || 'com.okey101.matik',
    projectKey: process.env.STUDIO_HUB_PROJECT_KEY || localEnv.STUDIO_HUB_PROJECT_KEY || ''
};
fs.writeFileSync(
    path.join(WWW, 'studio-hub.env.js'),
    `window.__STUDIO_HUB_ENV__ = ${JSON.stringify(hubEnv)};\n`,
    'utf8'
);

console.log(`[sync-web] Copied ${PUBLIC_FILES.length} public assets + generated www/studio-hub.env.js`);
