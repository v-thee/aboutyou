/**
 * ABOUT YOU - Tab 1: FEED (Retro Nokia SMS Messages)
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    let searchQuery = '';
    let activeFilter = 'all'; // 'all' | 'text' | 'media'

    function getFilteredMessages() {
        const messages = (AboutYou.app.state.messages || []).filter((m) => m.status === 'sent');
        const q = searchQuery.trim().toLowerCase();

        return messages.filter((msg) => {
            const hasMedia = Boolean(msg.media_path);
            if (activeFilter === 'text' && hasMedia) return false;
            if (activeFilter === 'media' && !hasMedia) return false;

            if (q) {
                const receiverName = (msg.receiver?.display_name || '').toLowerCase();
                if (!receiverName.includes(q)) return false;
            }
            return true;
        });
    }

    function openMessageOptions(msgId) {
        const msg = AboutYou.app.state.messages.find((m) => m.id === msgId);
        if (!msg) return;
        const esc = AboutYou.utils.escapeHtml;

        const bodyHtml = `
            <div class="modal-options-stack">
                <button type="button" class="btn btn-block" data-feed-opt="open">1. OPEN FULL MESSAGE</button>
                ${msg.media_path ? `<button type="button" class="btn btn-block" data-feed-opt="download">2. DOWNLOAD ATTACHMENT (${esc(msg.media_name || 'FILE')})</button>` : ''}
                <button type="button" class="btn btn-block" data-feed-opt="delete">${msg.media_path ? '3.' : '2.'} DELETE MESSAGE</button>
            </div>
        `;

        const modalEl = AboutYou.ui.openModal({
            title: 'MESSAGE OPTIONS',
            bodyHtml,
            rightActionText: 'CANCEL'
        });

        modalEl.querySelector('[data-feed-opt="open"]').addEventListener('click', () => {
            AboutYou.ui.closeModal();
            AboutYou.app.openMessageDetailModal(msg.id);
        });

        const dlOpt = modalEl.querySelector('[data-feed-opt="download"]');
        if (dlOpt) {
            dlOpt.addEventListener('click', async () => {
                AboutYou.ui.closeModal();
                await AboutYou.app.handleDownloadMessageMedia(msg);
            });
        }

        modalEl.querySelector('[data-feed-opt="delete"]').addEventListener('click', async () => {
            AboutYou.ui.closeModal();
            await AboutYou.app.deleteMessageById(msg.id);
        });
    }

    function render() {
        const listEl = document.getElementById('feedList');
        if (!listEl) return;

        const esc = AboutYou.utils.escapeHtml;
        const allSent = (AboutYou.app.state.messages || []).filter((m) => m.status === 'sent');
        const filtered = getFilteredMessages();

        if (!allSent.length) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <div>${AboutYou.ui.ICONS.envelope}</div>
                    <h3 class="empty-state-title">NO MESSAGES YET</h3>
                    <p class="empty-state-sub">Open COMPOSE to write words meant for someone.</p>
                    <button type="button" class="btn btn-primary btn-sm" id="feedGoComposeBtn">GO TO COMPOSE</button>
                </div>
            `;
            const goBtn = document.getElementById('feedGoComposeBtn');
            if (goBtn) {
                goBtn.addEventListener('click', () => AboutYou.app.switchTab('compose'));
            }
            return;
        }

        if (!filtered.length) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <div>${AboutYou.ui.ICONS.alert}</div>
                    <h3 class="empty-state-title">NO MATCHING MESSAGES</h3>
                    <p class="empty-state-sub">Try clearing the receiver search or switching filters.</p>
                </div>
            `;
            return;
        }

        listEl.innerHTML = filtered.map((msg) => {
            const receiverName = esc((msg.receiver?.display_name || 'SOMEONE').toUpperCase());
            const sender = esc(msg.sender_name);
            const dateStr = esc(AboutYou.utils.formatDateTime(msg.created_at));
            const signedUrl = msg.media_path ? (AboutYou.app.state.signedUrls[msg.media_path] || '') : '';
            const mediaHtml = msg.media_path ? AboutYou.app.renderMediaHtml(msg, signedUrl, false) : '';

            return `
                <article class="sms-screen" data-msg-id="${esc(msg.id)}">
                    <div class="sms-screen-top">
                        <span>${AboutYou.ui.ICONS.signal}</span>
                        <span class="sms-receiver-label">
                            <span>${receiverName}</span>
                            ${AboutYou.ui.ICONS.heart}
                        </span>
                        <span>${AboutYou.ui.ICONS.battery}</span>
                    </div>

                    <div class="sms-screen-body">
                        <div class="sms-content-col">
                            ${msg.content ? `<p class="sms-text">${esc(msg.content)}</p>` : ''}
                            ${mediaHtml}
                            <div class="sms-meta">
                                <span>FROM: @${sender}</span>
                                <span>${dateStr}</span>
                            </div>
                        </div>
                        <div class="sms-scroll-track" aria-hidden="true">
                            <div class="sms-scroll-thumb"></div>
                        </div>
                    </div>

                    <div class="sms-screen-softkeys">
                        <button type="button" class="softkey-btn" data-feed-options="${esc(msg.id)}">Options</button>
                        <button type="button" class="softkey-btn" data-open-msg="${esc(msg.id)}">Open</button>
                    </div>
                </article>
            `;
        }).join('');

        listEl.querySelectorAll('[data-feed-options]').forEach((btn) => {
            btn.addEventListener('click', () => openMessageOptions(btn.getAttribute('data-feed-options')));
        });

        listEl.querySelectorAll('[data-open-msg]').forEach((el) => {
            el.addEventListener('click', () => {
                const msg = AboutYou.app.state.messages.find((item) => item.id === el.getAttribute('data-open-msg'));
                if (msg?.media_path && (msg.media_type || '').toLowerCase().startsWith('image/')) {
                    AboutYou.app.openImageViewerModal(msg.id);
                } else {
                    AboutYou.app.openMessageDetailModal(el.getAttribute('data-open-msg'));
                }
            });
        });

        listEl.querySelectorAll('[data-open-image]').forEach((el) => {
            el.addEventListener('click', () => AboutYou.app.openImageViewerModal(el.getAttribute('data-open-image')));
        });

        listEl.querySelectorAll('[data-download-msg]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const msg = AboutYou.app.state.messages.find((m) => m.id === btn.getAttribute('data-download-msg'));
                if (msg) await AboutYou.app.handleDownloadMessageMedia(msg);
            });
        });
    }

    function init() {
        const searchInput = document.getElementById('feedSearchInput');
        const clearBtn = document.getElementById('feedSearchClear');

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                searchQuery = searchInput.value;
                if (clearBtn) clearBtn.hidden = !searchQuery;
                render();
            });
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                searchQuery = '';
                searchInput.value = '';
                clearBtn.hidden = true;
                render();
            });
        }

        document.querySelectorAll('[data-feed-filter]').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeFilter = btn.getAttribute('data-feed-filter') || 'all';
                document.querySelectorAll('[data-feed-filter]').forEach((b) => {
                    b.classList.toggle('is-active', b === btn);
                });
                render();
            });
        });
    }

    AboutYou.feed = {
        init,
        render
    };
})(window);
