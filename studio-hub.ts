/* ============================================================
   101 MATİK — DEV STUDIO HUB TYPESCRIPT CLIENT (studio-hub.ts)
   Hub: https://studio.msafakkus.workers.dev | Project: okey-101
   ============================================================ */

export interface StudioHubLinks {
    project_page: string;
    download_hub: string;
    privacy_policy: string;
    terms: string;
    account_deletion: string;
}

export interface StudioHubConfigResponse {
    project: { slug: string; name: string; platform_type: string };
    maintenance: { active: boolean; message: string };
    version: {
        latest_name: string;
        latest_code: number;
        min_required_code: number;
        force_update: boolean;
        update_available: boolean;
        must_update: boolean;
        release_notes: string;
        download_url: string;
        sha256: string;
    };
    announcement: { active: boolean; title: string; body: string; url: string };
    feature_flags: Record<string, boolean | string | number>;
    links: StudioHubLinks;
    timestamp: string;
}

export interface FeedbackPayload {
    submission_type: 'feedback' | 'bug_report';
    contact_email?: string;
    message: string;
    app_version?: string;
    device_info?: string;
}

export interface StudioHubOptions {
    baseUrl?: string;
    projectSlug?: string;
    projectKey?: string;
    packageId?: string;
    appVersion?: string;
    versionCode?: number;
}

export const STUDIO_HUB_DEFAULTS = {
    baseUrl: 'https://studio.msafakkus.workers.dev',
    projectSlug: 'okey-101',
    packageId: 'com.okey101.matik',
    appVersion: '2.1.0',
    versionCode: 3,
    links: {
        project_page: 'https://studio.msafakkus.workers.dev/projects/okey-101',
        privacy_policy: 'https://studio.msafakkus.workers.dev/projects/okey-101/privacy-policy',
        terms: 'https://studio.msafakkus.workers.dev/projects/okey-101/terms',
        account_deletion: 'https://studio.msafakkus.workers.dev/projects/okey-101/delete-account',
        download_hub: 'https://studio.msafakkus.workers.dev/projects/okey-101/download'
    } as StudioHubLinks
};

export class StudioHubClient {
    private baseUrl: string;
    private projectSlug: string;
    private projectKey: string;
    private packageId: string;
    private appVersion: string;
    private versionCode: number;
    private sessionId: string;
    private actorLabel = '';
    public config: StudioHubConfigResponse | null = null;
    public flags: Record<string, boolean | string | number> = {};

    constructor(opts: StudioHubOptions = {}) {
        this.baseUrl = (opts.baseUrl || STUDIO_HUB_DEFAULTS.baseUrl).replace(/\/+$/, '');
        this.projectSlug = opts.projectSlug || STUDIO_HUB_DEFAULTS.projectSlug;
        this.projectKey = opts.projectKey || '';
        this.packageId = opts.packageId || STUDIO_HUB_DEFAULTS.packageId;
        this.appVersion = opts.appVersion || STUDIO_HUB_DEFAULTS.appVersion;
        this.versionCode = opts.versionCode ?? STUDIO_HUB_DEFAULTS.versionCode;
        this.sessionId = 's_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }

    setProjectKey(key: string): void {
        this.projectKey = (key || '').trim();
    }

    private headers(): Record<string, string> {
        const h: Record<string, string> = { 'Content-Type': 'application/json' };
        if (this.projectKey) h['X-Project-Key'] = this.projectKey;
        return h;
    }

    private apiUrl(path: string): string {
        return `${this.baseUrl}/api/v1/projects/${encodeURIComponent(this.projectSlug)}${path}`;
    }

    async handshake(platform = 'web'): Promise<Record<string, unknown> | null> {
        if (!this.projectKey) return null;
        const res = await fetch(this.apiUrl('/handshake'), {
            method: 'POST',
            headers: this.headers(),
            body: JSON.stringify({
                platform,
                package_id: this.packageId,
                app_version: this.appVersion,
                version_code: this.versionCode,
                sdk: 'studio-hub-ts/1.0'
            })
        });
        return res.ok ? await res.json() : null;
    }

    async fetchConfig(): Promise<StudioHubConfigResponse | null> {
        const res = await fetch(this.apiUrl(`/config?version_code=${encodeURIComponent(String(this.versionCode))}`), {
            method: 'GET',
            headers: this.projectKey ? { 'X-Project-Key': this.projectKey } : {}
        });
        if (!res.ok) return null;
        const data = (await res.json()) as StudioHubConfigResponse;
        this.config = data;
        this.flags = data.feature_flags || {};
        return data;
    }

    isFlagEnabled(flagName: string, defaultValue = true): boolean {
        if (Object.prototype.hasOwnProperty.call(this.flags, flagName)) {
            return Boolean(this.flags[flagName]);
        }
        return defaultValue;
    }

    async sendEvent(eventType: string, extra: Record<string, unknown> = {}): Promise<void> {
        if (!this.projectKey) return;
        await fetch(this.apiUrl('/events'), {
            method: 'POST',
            keepalive: true,
            headers: this.headers(),
            body: JSON.stringify({
                source: 'web_sdk',
                event_type: eventType,
                session_id: this.sessionId,
                actor_label: this.actorLabel,
                app_version: this.appVersion,
                ...extra
            })
        }).catch(() => {});
    }

    login(actorLabel: string, metadata: Record<string, unknown> = {}): void {
        this.actorLabel = actorLabel;
        void this.sendEvent('auth_login', { event_name: 'user_login', actor_label: actorLabel, metadata });
    }

    logout(actorLabel?: string, metadata: Record<string, unknown> = {}): void {
        const label = actorLabel || this.actorLabel;
        void this.sendEvent('auth_logout', { event_name: 'user_logout', actor_label: label, metadata });
        this.actorLabel = '';
    }

    async sendFeedback(payload: FeedbackPayload): Promise<{ ok: boolean; data?: unknown }> {
        const res = await fetch(this.apiUrl('/feedback'), {
            method: 'POST',
            headers: this.headers(),
            body: JSON.stringify({
                submission_type: payload.submission_type,
                contact_email: (payload.contact_email || '').trim(),
                message: payload.message.trim(),
                app_version: payload.app_version || this.appVersion,
                device_info: payload.device_info || (typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown')
            })
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, data };
    }
}
