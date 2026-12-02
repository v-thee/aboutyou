/**
 * ABOUT YOU - Retro Phone UI, Pixel Icons, Loading & Notification System
 * Zero emojis: all icons are crisp inline pixel-art SVGs.
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    const ICONS = {
        signal: '<svg class="px-icon" width="22" height="14" viewBox="0 0 22 14" fill="currentColor" aria-hidden="true"><rect x="1" y="10" width="3" height="3"/><rect x="6" y="8" width="3" height="5"/><rect x="11" y="5" width="3" height="8"/><rect x="16" y="2" width="3" height="11"/></svg>',
        battery: '<svg class="px-icon" width="24" height="13" viewBox="0 0 24 13" fill="currentColor" aria-hidden="true"><path d="M2 2h17v9H2V2zm2 2v5h13V4H4zm16 1h2v3h-2V5z"/><rect x="5" y="5" width="3" height="3"/><rect x="9" y="5" width="3" height="3"/><rect x="13" y="5" width="3" height="3"/></svg>',
        heart: '<svg class="px-icon" width="16" height="14" viewBox="0 0 16 14" fill="currentColor" aria-hidden="true"><path d="M2 2h4v2H2V2zm8 0h4v2h-4V2zM0 4h16v4H0V4zm2 4h12v2H2V8zm2 2h8v2H4v-2zm2 2h4v2H6v-2z"/></svg>',
        mailbox: '<svg class="px-icon pixel-bounce" width="44" height="44" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><path d="M6 3h10v2H6V3zm-2 2h2v10H4V5zm12 0h2v10h-2V5zM6 5h10v2H6V5zm2 4h6v2H8V9zm-2 6h10v2H6v-2zm4 2h2v3h-2v-3z"/></svg>',
        check: '<svg class="px-icon" width="44" height="44" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><path d="M3 3h16v2H3V3zm0 14h16v2H3v-2zM3 5h2v12H3V5zm14 0h2v12h-2V5zM14 7h2v2h-2V7zm-2 2h2v2h-2V9zm-2 2h2v2h-2v-2zm-2 0h2v2H8v-2zm-2-2h2v2H6V9z"/></svg>',
        alert: '<svg class="px-icon" width="44" height="44" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><path d="M9 2h4v2H9V2zM7 4h2v2H7V4zm6 0h2v2h-2V4zM5 6h2v3H5V6zm10 0h2v3h-2V6zM3 9h2v5H3V9zm14 0h2v5h-2V9zM5 14h2v2H5v-2zm10 0h2v2h-2v-2zM7 16h8v2H7v-2zm3-9h2v5h-2V7zm0 6h2v2h-2v-2z"/></svg>',
        envelope: '<svg class="px-icon" width="44" height="44" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><path d="M2 5h18v2H2V5zm0 10h18v2H2v-2zM2 7h2v8H2V7zm16 0h2v8h-2V7zM4 7h2v2H4V7zm12 0h2v2h-2V7zm-2 2h2v2h-2V9zm-8 0h2v2H6V9zm2 2h6v2H8v-2z"/></svg>',
        user: '<svg class="px-icon" width="22" height="22" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M6 2h4v2H6V2zM5 4h6v3H5V4zm1 3h4v1H6V7zm-3 3h10v2H3v-2zm-1 2h12v2H2v-2z"/></svg>',
        file: '<svg class="px-icon" width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 1h7v2H3V1zm7 2h2v2h-2V3zM3 3h2v10H3V3zm9 2h2v8h-2V5zM3 13h11v2H3v-2zm3-7h5v2H6V6zm0 3h5v2H6V9z"/></svg>'
    };

    let overlayEl = null;
    let contentModalEl = null;

    function ensureOverlay() {
        if (overlayEl) return overlayEl;
        overlayEl = document.createElement('div');
        overlayEl.className = 'retro-modal-backdrop';
        overlayEl.setAttribute('role', 'dialog');
        overlayEl.setAttribute('aria-modal', 'true');
        overlayEl.hidden = true;
        document.body.appendChild(overlayEl);
        return overlayEl;
    }

    function ensureContentModal() {
        if (contentModalEl) return contentModalEl;
        contentModalEl = document.createElement('div');
        contentModalEl.className = 'retro-modal-backdrop';
        contentModalEl.setAttribute('role', 'dialog');
        contentModalEl.setAttribute('aria-modal', 'true');
        contentModalEl.hidden = true;
        contentModalEl.addEventListener('click', (e) => {
            if (e.target === contentModalEl) {
                closeModal();
            }
        });
        document.body.appendChild(contentModalEl);
        return contentModalEl;
    }

    function escapeText(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function hideOverlay() {
        if (!overlayEl) return;
        overlayEl.hidden = true;
        overlayEl.innerHTML = '';
    }

    function showLoading(title, iconName = 'mailbox', subtitle = 'PLEASE WAIT') {
        const el = ensureOverlay();
        const iconSvg = ICONS[iconName] || ICONS.mailbox;
        el.innerHTML = `
            <div class="retro-phone-dialog">
                <div class="retro-dialog-titlebar">
                    <span>ABOUT YOU</span>
                    <span>${ICONS.signal}</span>
                </div>
                <div class="retro-dialog-screen">
                    <h3 class="retro-dialog-heading">${escapeText(title)}</h3>
                    <div>${iconSvg}</div>
                    <div class="pixel-progress" aria-hidden="true">
                        <span></span><span></span><span></span><span></span><span></span>
                    </div>
                    ${subtitle ? `<p class="retro-dialog-detail">${escapeText(subtitle)}</p>` : ''}
                </div>
                <div class="retro-dialog-softkeys">
                    <span>STATUS: BUSY</span>
                    <span>...</span>
                </div>
            </div>
        `;
        el.hidden = false;
    }

    function showSuccess(title, detail = '', autoCloseMs = 1500) {
        return new Promise((resolve) => {
            const el = ensureOverlay();
            el.innerHTML = `
                <div class="retro-phone-dialog">
                    <div class="retro-dialog-titlebar">
                        <span>NOTICE</span>
                        <span>${ICONS.battery}</span>
                    </div>
                    <div class="retro-dialog-screen">
                        <h3 class="retro-dialog-heading">${escapeText(title)}</h3>
                        <div>${ICONS.check}</div>
                        ${detail ? `<p class="retro-dialog-detail">${escapeText(detail)}</p>` : ''}
                    </div>
                    <div class="retro-dialog-softkeys">
                        <span>DONE</span>
                        <button type="button" class="softkey-btn" data-retro-ok>OK</button>
                    </div>
                </div>
            `;
            el.hidden = false;

            let closed = false;
            const close = () => {
                if (closed) return;
                closed = true;
                hideOverlay();
                resolve();
            };

            const okBtn = el.querySelector('[data-retro-ok]');
            if (okBtn) okBtn.addEventListener('click', close);

            if (autoCloseMs > 0) {
                setTimeout(close, autoCloseMs);
            }
        });
    }

    function showError(title, detail = 'Something went wrong.') {
        return new Promise((resolve) => {
            const el = ensureOverlay();
            el.innerHTML = `
                <div class="retro-phone-dialog">
                    <div class="retro-dialog-titlebar">
                        <span>ALERT</span>
                        <span>!</span>
                    </div>
                    <div class="retro-dialog-screen">
                        <h3 class="retro-dialog-heading">${escapeText(title)}</h3>
                        <div>${ICONS.alert}</div>
                        <p class="retro-dialog-detail">${escapeText(detail)}</p>
                    </div>
                    <div class="retro-dialog-softkeys">
                        <span>ERROR</span>
                        <button type="button" class="softkey-btn" data-retro-ok>OK</button>
                    </div>
                </div>
            `;
            el.hidden = false;
            const okBtn = el.querySelector('[data-retro-ok]');
            if (okBtn) {
                okBtn.focus();
                okBtn.addEventListener('click', () => {
                    hideOverlay();
                    resolve();
                });
            }
        });
    }

    function confirm(title, detail = '') {
        return new Promise((resolve) => {
            const el = ensureOverlay();
            el.innerHTML = `
                <div class="retro-phone-dialog">
                    <div class="retro-dialog-titlebar">
                        <span>CONFIRM</span>
                        <span>?</span>
                    </div>
                    <div class="retro-dialog-screen">
                        <h3 class="retro-dialog-heading">${escapeText(title)}</h3>
                        <div>${ICONS.alert}</div>
                        ${detail ? `<p class="retro-dialog-detail">${escapeText(detail)}</p>` : ''}
                    </div>
                    <div class="retro-dialog-softkeys">
                        <button type="button" class="softkey-btn" data-retro-yes>YES</button>
                        <button type="button" class="softkey-btn" data-retro-no>NO</button>
                    </div>
                </div>
            `;
            el.hidden = false;

            const yesBtn = el.querySelector('[data-retro-yes]');
            const noBtn = el.querySelector('[data-retro-no]');
            yesBtn.addEventListener('click', () => {
                hideOverlay();
                resolve(true);
            });
            noBtn.addEventListener('click', () => {
                hideOverlay();
                resolve(false);
            });
            noBtn.focus();
        });
    }

    function openModal({ title, bodyHtml, leftActionText = '', onLeftAction = null, rightActionText = 'CLOSE', onRightAction = null }) {
        const el = ensureContentModal();
        el.innerHTML = `
            <div class="retro-phone-dialog retro-phone-dialog-wide">
                <div class="retro-dialog-titlebar">
                    <span>${escapeText(title)}</span>
                    <button type="button" class="softkey-btn" style="color:#fff;" data-modal-close>X</button>
                </div>
                <div class="retro-dialog-screen retro-dialog-screen-left">
                    ${bodyHtml}
                </div>
                <div class="retro-dialog-softkeys">
                    <div>
                        ${leftActionText ? `<button type="button" class="softkey-btn" data-modal-left>${escapeText(leftActionText)}</button>` : ''}
                    </div>
                    <button type="button" class="softkey-btn" data-modal-right>${escapeText(rightActionText)}</button>
                </div>
            </div>
        `;
        el.hidden = false;

        el.querySelector('[data-modal-close]').addEventListener('click', closeModal);
        el.querySelector('[data-modal-right]').addEventListener('click', () => {
            if (typeof onRightAction === 'function') {
                onRightAction();
            } else {
                closeModal();
            }
        });

        const leftBtn = el.querySelector('[data-modal-left]');
        if (leftBtn && typeof onLeftAction === 'function') {
            leftBtn.addEventListener('click', onLeftAction);
        }

        return el;
    }

    function closeModal() {
        if (!contentModalEl) return;
        contentModalEl.hidden = true;
        contentModalEl.innerHTML = '';
    }

    AboutYou.ui = {
        ICONS,
        showLoading,
        showSuccess,
        showError,
        confirm,
        hideOverlay,
        openModal,
        closeModal
    };
})(window);
