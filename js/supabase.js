/**
 * ABOUT YOU - Supabase Client & Storage Helpers
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};
    const cfg = global.ABOUT_YOU_CONFIG || {};

    let clientInstance = null;

    function isConfigured() {
        const url = (cfg.SUPABASE_URL || '').trim();
        const key = (cfg.SUPABASE_PUBLISHABLE_KEY || '').trim();
        if (!url || !key) return false;
        if (url.includes('YOUR_PROJECT_REF') || key.includes('YOUR_PUBLISHABLE_KEY_HERE')) {
            return false;
        }
        return /^https?:\/\/.+/i.test(url);
    }

    function getClient() {
        if (clientInstance) return clientInstance;
        if (!global.supabase || typeof global.supabase.createClient !== 'function') {
            throw new Error('Supabase SDK failed to load. Check your internet connection.');
        }
        if (!isConfigured()) {
            throw new Error(
                'Supabase is not configured yet. Please add your SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in js/config.js.'
            );
        }

        clientInstance = global.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        });
        return clientInstance;
    }

    function getBucket() {
        return cfg.STORAGE_BUCKET || 'about-you-media';
    }

    function getMaxMediaBytes() {
        return cfg.MAX_MEDIA_SIZE_BYTES || (25 * 1024 * 1024);
    }

    function sanitizeFileName(name) {
        return String(name || 'attachment')
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .replace(/_+/g, '_')
            .slice(-80);
    }

    async function uploadMediaFile(userId, folder, file) {
        if (!file) return null;
        if (file.size > getMaxMediaBytes()) {
            const mb = Math.round(getMaxMediaBytes() / (1024 * 1024));
            throw new Error(`File "${file.name}" exceeds the ${mb} MB limit.`);
        }

        const client = getClient();
        const safeName = sanitizeFileName(file.name);
        const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const path = `${userId}/${folder}/${unique}_${safeName}`;

        const { error } = await client.storage
            .from(getBucket())
            .upload(path, file, {
                cacheControl: '3600',
                upsert: false,
                contentType: file.type || 'application/octet-stream'
            });

        if (error) {
            throw error;
        }

        return {
            path,
            name: file.name,
            type: file.type || 'application/octet-stream',
            size: file.size || 0
        };
    }

    async function removeMediaFile(path) {
        if (!path) return;
        const client = getClient();
        const { error } = await client.storage.from(getBucket()).remove([path]);
        if (error) {
            console.warn('Storage removal warning:', error.message);
        }
    }

    async function getSignedUrl(path, expiresInSeconds = 3600) {
        if (!path) return '';
        const client = getClient();
        const { data, error } = await client.storage
            .from(getBucket())
            .createSignedUrl(path, expiresInSeconds);
        if (error) {
            console.warn('Signed URL warning:', error.message);
            return '';
        }
        return data?.signedUrl || '';
    }

    async function getSignedUrlsMap(paths, expiresInSeconds = 3600) {
        const cleanPaths = Array.from(new Set((paths || []).filter(Boolean)));
        const map = {};
        if (!cleanPaths.length) return map;

        const client = getClient();
        const { data, error } = await client.storage
            .from(getBucket())
            .createSignedUrls(cleanPaths, expiresInSeconds);

        if (error || !Array.isArray(data)) {
            console.warn('Batch signed URL warning:', error?.message);
            return map;
        }

        data.forEach((item) => {
            if (item && item.path && item.signedUrl) {
                map[item.path] = item.signedUrl;
            }
        });
        return map;
    }

    async function downloadMediaFile(path, filename) {
        if (!path) throw new Error('No media file path available.');
        const client = getClient();
        const { data, error } = await client.storage.from(getBucket()).download(path);
        if (error) throw error;

        const blobUrl = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename || path.split('/').pop() || 'download';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatDateTime(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        const day = String(d.getDate()).padStart(2, '0');
        const mon = months[d.getMonth()];
        const yr = d.getFullYear();
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${day} ${mon} ${yr} · ${hh}:${mm}`;
    }

    function formatDateShort(isoOrDate) {
        if (!isoOrDate) return '';
        const str = String(isoOrDate);
        const d = /^\d{4}-\d{2}-\d{2}$/.test(str)
            ? new Date(`${str}T00:00:00`)
            : new Date(str);
        if (Number.isNaN(d.getTime())) return str;
        const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
    }

    function formatBytes(bytes) {
        const n = Number(bytes || 0);
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    }

    function extractErrorMessage(err, fallback = 'Operation failed.') {
        if (!err) return fallback;
        if (typeof err === 'string') return err;
        return err.message || err.error_description || err.details || fallback;
    }

    AboutYou.supa = {
        isConfigured,
        getClient,
        getBucket,
        getMaxMediaBytes,
        uploadMediaFile,
        removeMediaFile,
        getSignedUrl,
        getSignedUrlsMap,
        downloadMediaFile
    };

    AboutYou.utils = {
        escapeHtml,
        formatDateTime,
        formatDateShort,
        formatBytes,
        extractErrorMessage
    };
})(window);
