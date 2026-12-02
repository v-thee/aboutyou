/**
 * ABOUT YOU - Main Authenticated Application Shell & Shared State
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    const VALID_TABS = ['feed', 'receiver', 'compose', 'pulse', 'profile'];

    const state = {
        user: null,
        profile: null,
        receivers: [],
        messages: [],
        pulses: [],
        signedUrls: {},
        activeTab: 'feed'
    };

    function switchTab(tabName) {
        const cleanTab = VALID_TABS.includes(tabName) ? tabName : 'feed';
        state.activeTab = cleanTab;

        document.querySelectorAll('.tab-panel').forEach((panel) => {
            panel.classList.toggle('is-active', panel.id === `tab-${cleanTab}`);
        });

        document.querySelectorAll('[data-tab]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-tab') === cleanTab);
        });

        if (global.location.hash !== `#${cleanTab}`) {
            history.replaceState(null, '', `#${cleanTab}`);
        }

        if (cleanTab === 'feed' && AboutYou.feed) {
            AboutYou.feed.render();
        } else if (cleanTab === 'receiver' && AboutYou.receivers) {
            AboutYou.receivers.render();
        } else if (cleanTab === 'compose' && AboutYou.compose) {
            AboutYou.compose.syncReceivers();
            AboutYou.compose.updateDraftShortcut();
        } else if (cleanTab === 'pulse' && AboutYou.pulse) {
            AboutYou.pulse.render();
        } else if (cleanTab === 'profile' && AboutYou.profile) {
            AboutYou.profile.render();
        }
    }

    async function ensureProfile(client, user) {
        const { data, error } = await client
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();

        if (error) throw error;
        if (data) return data;

        // Fallback if profile trigger was not yet run or user existed before trigger
        const fallbackUsername = (
            user.user_metadata?.username ||
            `user_${user.id.replace(/-/g, '').slice(0, 10)}`
        ).toLowerCase();
        const fallbackDisplay = user.user_metadata?.display_name || fallbackUsername;

        const { data: inserted, error: insertErr } = await client
            .from('profiles')
            .insert({
                id: user.id,
                username: fallbackUsername,
                display_name: fallbackDisplay
            })
            .select('*')
            .single();

        if (insertErr) throw insertErr;
        return inserted;
    }

    async function loadAllData() {
        const client = AboutYou.supa.getClient();
        const userId = state.user.id;

        const [profileData, receiversRes, messagesRes, pulsesRes] = await Promise.all([
            ensureProfile(client, state.user),
            client
                .from('receivers')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false }),
            client
                .from('messages')
                .select('*, receiver:receivers(id, display_name, avatar_path)')
                .eq('user_id', userId)
                .order('created_at', { ascending: false }),
            client
                .from('pulses')
                .select('*')
                .eq('user_id', userId)
                .order('pulse_date', { ascending: false })
        ]);

        if (receiversRes.error) throw receiversRes.error;
        if (messagesRes.error) throw messagesRes.error;
        if (pulsesRes.error) throw pulsesRes.error;

        state.profile = profileData;
        state.receivers = receiversRes.data || [];
        state.messages = messagesRes.data || [];
        state.pulses = pulsesRes.data || [];

        await refreshSignedUrls();
        updateTopbar();
    }

    async function refreshSignedUrls() {
        const paths = [];
        if (state.profile?.avatar_path) paths.push(state.profile.avatar_path);
        if (state.profile?.banner_path) paths.push(state.profile.banner_path);
        state.receivers.forEach((r) => {
            if (r.avatar_path) paths.push(r.avatar_path);
        });
        state.messages.forEach((m) => {
            if (m.media_path) paths.push(m.media_path);
        });

        state.signedUrls = await AboutYou.supa.getSignedUrlsMap(paths, 3600);
    }

    async function refreshMessages() {
        const client = AboutYou.supa.getClient();
        const { data, error } = await client
            .from('messages')
            .select('*, receiver:receivers(id, display_name, avatar_path)')
            .eq('user_id', state.user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;
        state.messages = data || [];
        await refreshSignedUrls();
        renderAllViews();
    }

    async function refreshReceivers() {
        const client = AboutYou.supa.getClient();
        const { data, error } = await client
            .from('receivers')
            .select('*')
            .eq('user_id', state.user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;
        state.receivers = data || [];
        await refreshSignedUrls();
        // Also refresh messages so joined receiver names stay in sync
        await refreshMessages();
    }

    async function refreshPulses() {
        const client = AboutYou.supa.getClient();
        const { data, error } = await client
            .from('pulses')
            .select('*')
            .eq('user_id', state.user.id)
            .order('pulse_date', { ascending: false });

        if (error) throw error;
        state.pulses = data || [];
        if (AboutYou.pulse) AboutYou.pulse.render();
        if (AboutYou.profile) AboutYou.profile.render();
    }

    function updateTopbar() {
        const handleEl = document.getElementById('topbarUsername');
        if (handleEl && state.profile) {
            handleEl.textContent = `@${state.profile.username}`;
        }
    }

    function renderAllViews() {
        updateTopbar();
        if (AboutYou.feed) AboutYou.feed.render();
        if (AboutYou.receivers) AboutYou.receivers.render();
        if (AboutYou.compose) {
            AboutYou.compose.syncReceivers();
            AboutYou.compose.syncSenderDefault();
            AboutYou.compose.updateDraftShortcut();
        }
        if (AboutYou.pulse) AboutYou.pulse.render();
        if (AboutYou.profile) AboutYou.profile.render();
    }

    function openMessageDetailModal(messageId) {
        const msg = state.messages.find((m) => m.id === messageId);
        if (!msg) return;
        const esc = AboutYou.utils.escapeHtml;
        const receiverLabel = msg.receiver?.display_name || 'UNASSIGNED';
        const mediaUrl = msg.media_path ? state.signedUrls[msg.media_path] || '' : '';

        let mediaHtml = '';
        if (msg.media_path) {
            mediaHtml = renderMediaHtml(msg, mediaUrl, true);
        }

        const bodyHtml = `
            <div style="border:2px solid #000;background:#ececec;padding:14px;">
                <div style="display:flex;justify-content:space-between;border-bottom:1px solid #000;padding-bottom:6px;margin-bottom:10px;font-size:18px;">
                    <span>TO: ${esc(receiverLabel.toUpperCase())}</span>
                    <span>${msg.status === 'draft' ? 'DRAFT' : 'SENT'}</span>
                </div>
                ${msg.content ? `<p style="margin:0 0 12px;font-size:23px;white-space:pre-wrap;word-break:break-word;">${esc(msg.content)}</p>` : ''}
                ${mediaHtml}
                <div style="border-top:1px dotted #444;padding-top:8px;margin-top:10px;font-size:17px;color:#444;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                    <span>FROM: @${esc(msg.sender_name)}</span>
                    <span>${esc(AboutYou.utils.formatDateTime(msg.created_at))}</span>
                </div>
            </div>
        `;

        const modalEl = AboutYou.ui.openModal({
            title: msg.status === 'draft' ? 'SAVED DRAFT' : 'MESSAGE',
            bodyHtml,
            leftActionText: msg.media_path ? 'DOWNLOAD MEDIA' : (msg.status === 'draft' ? 'OPEN IN COMPOSE' : 'DELETE'),
            onLeftAction: async () => {
                if (msg.media_path) {
                    await handleDownloadMessageMedia(msg);
                } else if (msg.status === 'draft') {
                    AboutYou.ui.closeModal();
                    AboutYou.compose.loadDraft(msg);
                    switchTab('compose');
                } else {
                    await deleteMessageById(msg.id, true);
                }
            },
            rightActionText: 'CLOSE'
        });

        const dlBtn = modalEl.querySelector('[data-modal-download-btn]');
        if (dlBtn) {
            dlBtn.addEventListener('click', () => handleDownloadMessageMedia(msg));
        }
    }

    async function openImageViewerModal(messageId) {
        const msg = state.messages.find((m) => m.id === messageId);
        if (!msg?.media_path || !(msg.media_type || '').toLowerCase().startsWith('image/')) return;

        try {
            const imageUrl = await AboutYou.supa.getSignedUrl(msg.media_path);
            if (!imageUrl) throw new Error('Could not create a secure link for this image.');

            const esc = AboutYou.utils.escapeHtml;
            const fileName = msg.media_name || msg.media_path.split('/').pop() || 'image';
            const userAgent = global.navigator.userAgent || '';
            const isIOS = /iPad|iPhone|iPod/i.test(userAgent) ||
                (global.navigator.platform === 'MacIntel' && global.navigator.maxTouchPoints > 1);
            const downloadAction = isIOS
                ? `<a class="btn btn-primary image-viewer-download" href="${esc(imageUrl)}" target="_blank" rel="noopener noreferrer">DOWNLOAD IMAGE</a>`
                : '<button type="button" class="btn btn-primary image-viewer-download" data-image-viewer-download>DOWNLOAD IMAGE</button>';
            const iosSaveHint = isIOS
                ? '<p class="image-viewer-hint">On iPhone or iPad, open the original image, then touch and hold it to save or share.</p>'
                : '';
            const bodyHtml = `
                <div class="image-viewer">
                    <img class="image-viewer-image" src="${esc(imageUrl)}" alt="${esc(fileName)}">
                    <p class="image-viewer-filename">${esc(fileName)}</p>
                    ${downloadAction}
                    ${iosSaveHint}
                </div>
            `;

            const modalEl = AboutYou.ui.openModal({
                title: 'IMAGE VIEWER',
                bodyHtml,
                rightActionText: 'CLOSE'
            });
            modalEl.querySelector('.retro-phone-dialog').classList.add('retro-image-viewer-dialog');
            modalEl.querySelector('.retro-dialog-screen-left').classList.add('retro-image-viewer-screen');

            const downloadBtn = modalEl.querySelector('[data-image-viewer-download]');
            if (downloadBtn) {
                downloadBtn.addEventListener('click', () => handleDownloadMessageMedia(msg));
            }
        } catch (err) {
            await AboutYou.ui.showError('IMAGE UNAVAILABLE', AboutYou.utils.extractErrorMessage(err));
        }
    }

    async function handleDownloadMessageMedia(msg) {
        if (!msg?.media_path) return;
        AboutYou.ui.showLoading('DOWNLOADING...', 'file', msg.media_name || 'PREPARING FILE');
        try {
            await AboutYou.supa.downloadMediaFile(msg.media_path, msg.media_name || 'attachment');
            await AboutYou.ui.showSuccess('DOWNLOAD READY!', msg.media_name || '', 1000);
        } catch (err) {
            await AboutYou.ui.showError('DOWNLOAD FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    async function deleteMessageById(messageId, closeModalAfter = false) {
        const msg = state.messages.find((m) => m.id === messageId);
        if (!msg) return;

        const ok = await AboutYou.ui.confirm(
            'DELETE MESSAGE?',
            'This message will be permanently removed.'
        );
        if (!ok) return;

        AboutYou.ui.showLoading('DELETING...', 'alert', 'REMOVING RECORD');
        try {
            const client = AboutYou.supa.getClient();
            if (msg.media_path) {
                await AboutYou.supa.removeMediaFile(msg.media_path);
            }
            const { error } = await client
                .from('messages')
                .delete()
                .eq('id', msg.id)
                .eq('user_id', state.user.id);

            if (error) throw error;

            if (closeModalAfter) {
                AboutYou.ui.closeModal();
            }
            await refreshMessages();
            await AboutYou.ui.showSuccess('DELETED!', '', 1100);
        } catch (err) {
            await AboutYou.ui.showError('DELETE FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    function renderMediaHtml(msg, signedUrl, inModal = false) {
        const esc = AboutYou.utils.escapeHtml;
        const type = (msg.media_type || '').toLowerCase();
        const name = esc(msg.media_name || 'attachment');
        const size = AboutYou.utils.formatBytes(msg.media_size);

        if (!signedUrl) {
            return `
                <div class="sms-media-box">
                    <div class="sms-media-file">
                        <span>${AboutYou.ui.ICONS.file} ${name} (${size})</span>
                        <span>UNAVAILABLE</span>
                    </div>
                </div>
            `;
        }

        if (type.startsWith('image/')) {
            return `
                <div class="sms-media-box">
                    <img src="${esc(signedUrl)}" alt="${name}" class="sms-media-thumb" ${inModal ? '' : `data-open-image="${esc(msg.id)}"`}>
                    <div class="sms-media-file" style="border-top:1px solid #000;margin-top:6px;">
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</span>
                        ${inModal
                            ? `<button type="button" class="btn btn-sm" data-modal-download-btn>DOWNLOAD</button>`
                            : `<button type="button" class="btn btn-sm" data-download-msg="${esc(msg.id)}">DOWNLOAD</button>`}
                    </div>
                </div>
            `;
        }

        if (type.startsWith('video/')) {
            return `
                <div class="sms-media-box">
                    <video controls preload="metadata" class="sms-media-video" src="${esc(signedUrl)}"></video>
                    <div class="sms-media-file" style="border-top:1px solid #000;margin-top:6px;">
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</span>
                        ${inModal
                            ? `<button type="button" class="btn btn-sm" data-modal-download-btn>DOWNLOAD</button>`
                            : `<button type="button" class="btn btn-sm" data-download-msg="${esc(msg.id)}">DOWNLOAD</button>`}
                    </div>
                </div>
            `;
        }

        if (type.startsWith('audio/')) {
            return `
                <div class="sms-media-box">
                    <audio controls preload="metadata" class="sms-media-audio" src="${esc(signedUrl)}"></audio>
                    <div class="sms-media-file" style="margin-top:4px;">
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</span>
                        ${inModal
                            ? `<button type="button" class="btn btn-sm" data-modal-download-btn>DOWNLOAD</button>`
                            : `<button type="button" class="btn btn-sm" data-download-msg="${esc(msg.id)}">DOWNLOAD</button>`}
                    </div>
                </div>
            `;
        }

        return `
            <div class="sms-media-box">
                <div class="sms-media-file">
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${AboutYou.ui.ICONS.file} ${name} (${size})</span>
                    ${inModal
                        ? `<button type="button" class="btn btn-sm" data-modal-download-btn>DOWNLOAD</button>`
                        : `<button type="button" class="btn btn-sm" data-download-msg="${esc(msg.id)}">DOWNLOAD</button>`}
                </div>
            </div>
        `;
    }

    async function initApp() {
        if (!AboutYou.supa.isConfigured()) {
            await AboutYou.ui.showError(
                'CONFIG REQUIRED',
                'Please configure js/config.js with your Supabase project URL and publishable key.'
            );
            global.location.replace('index.html');
            return;
        }

        try {
            const client = AboutYou.supa.getClient();
            const { data, error } = await client.auth.getSession();
            if (error || !data?.session?.user) {
                global.location.replace('index.html');
                return;
            }

            state.user = data.session.user;

            client.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_OUT' || !session) {
                    global.location.replace('index.html');
                }
            });

            // Wire tab buttons
            document.querySelectorAll('[data-tab]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    switchTab(btn.getAttribute('data-tab'));
                });
            });

            AboutYou.ui.showLoading('LOADING INBOX...', 'mailbox', 'CONNECTING TO ARCHIVE');
            await loadAllData();
            AboutYou.ui.hideOverlay();

            if (AboutYou.feed) AboutYou.feed.init();
            if (AboutYou.receivers) AboutYou.receivers.init();
            if (AboutYou.compose) AboutYou.compose.init();
            if (AboutYou.pulse) AboutYou.pulse.init();
            if (AboutYou.profile) AboutYou.profile.init();

            renderAllViews();

            const hashTab = (global.location.hash || '').replace('#', '').toLowerCase();
            switchTab(VALID_TABS.includes(hashTab) ? hashTab : 'feed');
        } catch (err) {
            AboutYou.ui.hideOverlay();
            await AboutYou.ui.showError('SESSION ERROR', AboutYou.utils.extractErrorMessage(err));
            global.location.replace('login.html');
        }
    }

    AboutYou.app = {
        state,
        switchTab,
        loadAllData,
        refreshMessages,
        refreshReceivers,
        refreshPulses,
        refreshSignedUrls,
        renderAllViews,
        openMessageDetailModal,
        openImageViewerModal,
        handleDownloadMessageMedia,
        deleteMessageById,
        renderMediaHtml
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (document.body.getAttribute('data-page') === 'app') {
            initApp();
        }
    });
})(window);
