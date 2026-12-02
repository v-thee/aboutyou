/**
 * ABOUT YOU - Tab 2: RECEIVER (Manage Receiver Personas)
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    function openReceiverFormModal(existingReceiver = null, onSavedCallback = null) {
        const esc = AboutYou.utils.escapeHtml;
        const isEdit = Boolean(existingReceiver);
        const existingAvatarUrl = existingReceiver?.avatar_path
            ? (AboutYou.app.state.signedUrls[existingReceiver.avatar_path] || '')
            : '';

        let selectedFile = null;
        let removeExistingAvatar = false;

        const bodyHtml = `
            <form id="receiverModalForm">
                <div class="field-group">
                    <label for="recDisplayNameInput" class="field-label">DISPLAY NAME *</label>
                    <input
                        type="text"
                        id="recDisplayNameInput"
                        class="retro-input"
                        maxlength="40"
                        value="${isEdit ? esc(existingReceiver.display_name) : ''}"
                        placeholder="e.g. MY LOVE, FUTURE ME"
                        required
                    >
                </div>

                <div class="field-group">
                    <label for="recDescInput" class="field-label">SHORT DESCRIPTION (OPTIONAL)</label>
                    <textarea
                        id="recDescInput"
                        class="retro-textarea"
                        style="min-height:86px;"
                        maxlength="180"
                        placeholder="who this space is written for..."
                    >${isEdit ? esc(existingReceiver.description || '') : ''}</textarea>
                </div>

                <div class="field-group" style="margin-bottom:0;">
                    <label class="field-label">AVATAR (OPTIONAL)</label>
                    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                        <div class="receiver-avatar" id="recModalAvatarPreview">
                            ${existingAvatarUrl
                                ? `<img src="${esc(existingAvatarUrl)}" alt="Receiver avatar">`
                                : AboutYou.ui.ICONS.heart}
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-sm" id="recChooseAvatarBtn">CHOOSE IMAGE</button>
                            <button type="button" class="btn btn-sm" id="recRemoveAvatarBtn" ${existingAvatarUrl ? '' : 'hidden'}>REMOVE</button>
                        </div>
                        <input type="file" id="recAvatarFileInput" accept="image/*" hidden>
                    </div>
                </div>
            </form>
        `;

        const modalEl = AboutYou.ui.openModal({
            title: isEdit ? 'EDIT RECEIVER' : 'NEW RECEIVER',
            bodyHtml,
            leftActionText: isEdit ? 'SAVE CHANGES' : 'CREATE RECEIVER',
            onLeftAction: async () => {
                const nameInput = modalEl.querySelector('#recDisplayNameInput');
                const descInput = modalEl.querySelector('#recDescInput');
                const displayName = nameInput.value.trim();
                const description = descInput.value.trim();

                if (!displayName) {
                    await AboutYou.ui.showError('NAME REQUIRED', 'Please enter a display name for this receiver.');
                    return;
                }

                AboutYou.ui.showLoading(
                    isEdit ? 'UPDATING RECEIVER...' : 'CREATING RECEIVER...',
                    'envelope',
                    displayName.toUpperCase()
                );

                try {
                    const client = AboutYou.supa.getClient();
                    const userId = AboutYou.app.state.user.id;
                    let avatarPath = isEdit ? (existingReceiver.avatar_path || '') : '';

                    if (removeExistingAvatar && avatarPath) {
                        await AboutYou.supa.removeMediaFile(avatarPath);
                        avatarPath = '';
                    }

                    if (selectedFile) {
                        if (avatarPath) {
                            await AboutYou.supa.removeMediaFile(avatarPath);
                        }
                        const uploaded = await AboutYou.supa.uploadMediaFile(userId, 'receivers', selectedFile);
                        avatarPath = uploaded.path;
                    }

                    let savedRow = null;
                    if (isEdit) {
                        const { data, error } = await client
                            .from('receivers')
                            .update({
                                display_name: displayName,
                                description,
                                avatar_path: avatarPath
                            })
                            .eq('id', existingReceiver.id)
                            .eq('user_id', userId)
                            .select('*')
                            .single();
                        if (error) throw error;
                        savedRow = data;
                    } else {
                        const { data, error } = await client
                            .from('receivers')
                            .insert({
                                user_id: userId,
                                display_name: displayName,
                                description,
                                avatar_path: avatarPath
                            })
                            .select('*')
                            .single();
                        if (error) throw error;
                        savedRow = data;
                    }

                    AboutYou.ui.closeModal();
                    await AboutYou.app.refreshReceivers();
                    await AboutYou.ui.showSuccess(
                        isEdit ? 'RECEIVER UPDATED!' : 'RECEIVER CREATED!',
                        displayName.toUpperCase(),
                        1200
                    );
                    if (typeof onSavedCallback === 'function') {
                        onSavedCallback(savedRow);
                    }
                } catch (err) {
                    await AboutYou.ui.showError('SAVE FAILED', AboutYou.utils.extractErrorMessage(err));
                }
            },
            rightActionText: 'CANCEL'
        });

        const fileInput = modalEl.querySelector('#recAvatarFileInput');
        const chooseBtn = modalEl.querySelector('#recChooseAvatarBtn');
        const removeBtn = modalEl.querySelector('#recRemoveAvatarBtn');
        const previewBox = modalEl.querySelector('#recModalAvatarPreview');

        chooseBtn.addEventListener('click', () => fileInput.click());

        fileInput.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) {
                AboutYou.ui.showError('INVALID FILE', 'Please select an image file for the avatar.');
                fileInput.value = '';
                return;
            }
            selectedFile = file;
            removeExistingAvatar = false;
            const url = URL.createObjectURL(file);
            previewBox.innerHTML = `<img src="${url}" alt="Avatar preview">`;
            removeBtn.hidden = false;
        });

        removeBtn.addEventListener('click', () => {
            selectedFile = null;
            fileInput.value = '';
            removeExistingAvatar = true;
            previewBox.innerHTML = AboutYou.ui.ICONS.heart;
            removeBtn.hidden = true;
        });
    }

    function openReceiverMessagesModal(receiver) {
        const esc = AboutYou.utils.escapeHtml;
        const msgs = (AboutYou.app.state.messages || []).filter(
            (m) => m.receiver_id === receiver.id && m.status === 'sent'
        );

        let listHtml = '';
        if (!msgs.length) {
            listHtml = `
                <div class="empty-state">
                    <h4 class="empty-state-title">NO SENT MESSAGES YET</h4>
                    <p class="empty-state-sub">No messages have been sent to ${esc(receiver.display_name)}.</p>
                </div>
            `;
        } else {
            listHtml = `<div class="archive-list">` + msgs.map((m) => `
                <div class="archive-item" data-rec-msg="${esc(m.id)}">
                    <div class="archive-item-main">
                        <div class="archive-item-title">${esc(AboutYou.utils.formatDateTime(m.created_at))} ${m.media_path ? '· [MEDIA]' : ''}</div>
                        <div class="archive-item-snippet">${esc(m.content || m.media_name || '(media attachment)')}</div>
                    </div>
                    <span class="btn btn-sm">OPEN</span>
                </div>
            `).join('') + `</div>`;
        }

        const modalEl = AboutYou.ui.openModal({
            title: `TO: ${receiver.display_name.toUpperCase()}`,
            bodyHtml: listHtml,
            leftActionText: 'WRITE MESSAGE',
            onLeftAction: () => {
                AboutYou.ui.closeModal();
                AboutYou.compose.openForReceiver(receiver.id);
                AboutYou.app.switchTab('compose');
            },
            rightActionText: 'CLOSE'
        });

        modalEl.querySelectorAll('[data-rec-msg]').forEach((item) => {
            item.addEventListener('click', () => {
                const msgId = item.getAttribute('data-rec-msg');
                AboutYou.ui.closeModal();
                AboutYou.app.openMessageDetailModal(msgId);
            });
        });
    }

    async function deleteReceiver(receiver) {
        const count = (AboutYou.app.state.messages || []).filter((m) => m.receiver_id === receiver.id).length;
        const detail = count > 0
            ? `Deleting "${receiver.display_name}" will also remove ${count} message(s) addressed to them.`
            : `Delete receiver "${receiver.display_name}"?`;

        const ok = await AboutYou.ui.confirm('DELETE RECEIVER?', detail);
        if (!ok) return;

        AboutYou.ui.showLoading('DELETING...', 'alert', receiver.display_name.toUpperCase());
        try {
            const client = AboutYou.supa.getClient();

            // Clean up any media files attached to messages for this receiver
            const linkedMsgs = (AboutYou.app.state.messages || []).filter((m) => m.receiver_id === receiver.id);
            for (const m of linkedMsgs) {
                if (m.media_path) {
                    await AboutYou.supa.removeMediaFile(m.media_path);
                }
            }
            if (receiver.avatar_path) {
                await AboutYou.supa.removeMediaFile(receiver.avatar_path);
            }

            const { error } = await client
                .from('receivers')
                .delete()
                .eq('id', receiver.id)
                .eq('user_id', AboutYou.app.state.user.id);

            if (error) throw error;

            await AboutYou.app.refreshReceivers();
            await AboutYou.ui.showSuccess('DELETED!', '', 1100);
        } catch (err) {
            await AboutYou.ui.showError('DELETE FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    function render() {
        const gridEl = document.getElementById('receiversGrid');
        if (!gridEl) return;

        const esc = AboutYou.utils.escapeHtml;
        const receivers = AboutYou.app.state.receivers || [];
        const messages = AboutYou.app.state.messages || [];

        if (!receivers.length) {
            gridEl.innerHTML = `
                <div class="empty-state" style="grid-column:1 / -1;">
                    <div>${AboutYou.ui.ICONS.user}</div>
                    <h3 class="empty-state-title">NO RECEIVERS YET</h3>
                    <p class="empty-state-sub">Create a persona for someone you want to write to.</p>
                    <button type="button" class="btn btn-primary btn-sm" id="emptyNewReceiverBtn">+ ADD RECEIVER</button>
                </div>
            `;
            const emptyBtn = document.getElementById('emptyNewReceiverBtn');
            if (emptyBtn) emptyBtn.addEventListener('click', () => openReceiverFormModal(null));
            return;
        }

        gridEl.innerHTML = receivers.map((rec) => {
            const avatarUrl = rec.avatar_path ? (AboutYou.app.state.signedUrls[rec.avatar_path] || '') : '';
            const sentCount = messages.filter((m) => m.receiver_id === rec.id && m.status === 'sent').length;
            const createdStr = AboutYou.utils.formatDateShort(rec.created_at);

            return `
                <article class="receiver-card">
                    <div class="receiver-card-head">
                        <div class="receiver-avatar">
                            ${avatarUrl
                                ? `<img src="${esc(avatarUrl)}" alt="${esc(rec.display_name)}">`
                                : AboutYou.ui.ICONS.heart}
                        </div>
                        <div style="min-width:0;">
                            <h3 class="receiver-name">${esc(rec.display_name)}</h3>
                            <div class="receiver-date">ADDED ${esc(createdStr)} · ${sentCount} MSG${sentCount === 1 ? '' : 'S'}</div>
                        </div>
                    </div>
                    <div class="receiver-card-body">
                        <p class="receiver-desc">${rec.description ? esc(rec.description) : '<span style="color:#777;">No description.</span>'}</p>
                    </div>
                    <div class="receiver-card-actions">
                        <button type="button" data-rec-view="${esc(rec.id)}">MESSAGES</button>
                        <button type="button" data-rec-edit="${esc(rec.id)}">EDIT</button>
                        <button type="button" data-rec-del="${esc(rec.id)}">DELETE</button>
                    </div>
                </article>
            `;
        }).join('');

        gridEl.querySelectorAll('[data-rec-view]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const rec = receivers.find((r) => r.id === btn.getAttribute('data-rec-view'));
                if (rec) openReceiverMessagesModal(rec);
            });
        });

        gridEl.querySelectorAll('[data-rec-edit]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const rec = receivers.find((r) => r.id === btn.getAttribute('data-rec-edit'));
                if (rec) openReceiverFormModal(rec);
            });
        });

        gridEl.querySelectorAll('[data-rec-del]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const rec = receivers.find((r) => r.id === btn.getAttribute('data-rec-del'));
                if (rec) deleteReceiver(rec);
            });
        });
    }

    function init() {
        const newBtn = document.getElementById('newReceiverBtn');
        if (newBtn) {
            newBtn.addEventListener('click', () => openReceiverFormModal(null));
        }
    }

    AboutYou.receivers = {
        init,
        render,
        openReceiverFormModal
    };
})(window);
