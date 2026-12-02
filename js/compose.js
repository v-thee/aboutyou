/**
 * ABOUT YOU - Tab 3: COMPOSE (Envelope Landing -> Retro SMS Composer + Options Menu)
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    let currentDraftId = null;
    let selectedFile = null;
    let existingMedia = null; // { path, name, type, size }
    let removeExistingMedia = false;

    function getElements() {
        return {
            envelopeStage: document.getElementById('composeEnvelopeStage'),
            editorStage: document.getElementById('composeEditorStage'),
            openBtn: document.getElementById('openComposerBtn'),
            draftShortcut: document.getElementById('composeDraftShortcut'),
            openLatestDraftBtn: document.getElementById('openLatestDraftBtn'),
            modeLabel: document.getElementById('composeModeLabel'),
            fromInput: document.getElementById('composeFromInput'),
            toSelect: document.getElementById('composeToSelect'),
            quickReceiverBtn: document.getElementById('composeQuickReceiverBtn'),
            messageInput: document.getElementById('composeMessageInput'),
            charCount: document.getElementById('composeCharCount'),
            draftBadge: document.getElementById('composeDraftBadge'),
            mediaPreview: document.getElementById('composeMediaPreview'),
            mediaThumb: document.getElementById('composeMediaThumb'),
            mediaName: document.getElementById('composeMediaName'),
            mediaSize: document.getElementById('composeMediaSize'),
            removeMediaBtn: document.getElementById('composeRemoveMediaBtn'),
            fileInput: document.getElementById('composeFileInput'),
            optionsBtn: document.getElementById('composeOptionsBtn'),
            exitBtn: document.getElementById('composeExitBtn'),
            optionsMenu: document.getElementById('composeOptionsMenu')
        };
    }

    function syncReceivers(selectIdAfter = null) {
        const { toSelect } = getElements();
        if (!toSelect) return;

        const currentVal = selectIdAfter !== null ? selectIdAfter : toSelect.value;
        const receivers = AboutYou.app.state.receivers || [];

        toSelect.innerHTML = '<option value="">-- SELECT RECEIVER --</option>';
        receivers.forEach((rec) => {
            const opt = document.createElement('option');
            opt.value = rec.id;
            opt.textContent = rec.display_name;
            toSelect.appendChild(opt);
        });

        if (currentVal && receivers.some((r) => r.id === currentVal)) {
            toSelect.value = currentVal;
        }
    }

    function syncSenderDefault() {
        const { fromInput } = getElements();
        const username = AboutYou.app.state.profile?.username || '';
        if (fromInput && !fromInput.value.trim() && username) {
            fromInput.value = username;
        }
    }

    function updateDraftShortcut() {
        const { draftShortcut, openLatestDraftBtn } = getElements();
        if (!draftShortcut || !openLatestDraftBtn) return;
        const drafts = (AboutYou.app.state.messages || []).filter((m) => m.status === 'draft');
        if (drafts.length > 0) {
            draftShortcut.hidden = false;
            openLatestDraftBtn.textContent = `OPEN SAVED DRAFT (${drafts.length})`;
        } else {
            draftShortcut.hidden = true;
        }
    }

    function updateCharCounter() {
        const { messageInput, charCount } = getElements();
        if (!messageInput || !charCount) return;
        const len = messageInput.value.length;
        const segments = len === 0 ? 0 : Math.ceil(len / 160);
        charCount.textContent = segments > 0 ? `${len} CHARS · ${segments} SMS` : '0 CHARS';
    }

    function renderMediaPreview() {
        const { mediaPreview, mediaThumb, mediaName, mediaSize } = getElements();
        if (!mediaPreview) return;

        if (selectedFile) {
            mediaPreview.hidden = false;
            mediaName.textContent = selectedFile.name;
            mediaSize.textContent = AboutYou.utils.formatBytes(selectedFile.size);
            if (selectedFile.type.startsWith('image/')) {
                mediaThumb.src = URL.createObjectURL(selectedFile);
                mediaThumb.hidden = false;
            } else {
                mediaThumb.hidden = true;
                mediaThumb.removeAttribute('src');
            }
            return;
        }

        if (existingMedia && !removeExistingMedia && existingMedia.path) {
            mediaPreview.hidden = false;
            mediaName.textContent = existingMedia.name || 'attachment';
            mediaSize.textContent = AboutYou.utils.formatBytes(existingMedia.size || 0);
            const url = AboutYou.app.state.signedUrls[existingMedia.path] || '';
            if ((existingMedia.type || '').startsWith('image/') && url) {
                mediaThumb.src = url;
                mediaThumb.hidden = false;
            } else {
                mediaThumb.hidden = true;
                mediaThumb.removeAttribute('src');
            }
            return;
        }

        mediaPreview.hidden = true;
        mediaThumb.hidden = true;
        mediaThumb.removeAttribute('src');
    }

    function resetComposerFields() {
        const els = getElements();
        currentDraftId = null;
        selectedFile = null;
        existingMedia = null;
        removeExistingMedia = false;

        if (els.fileInput) els.fileInput.value = '';
        if (els.fromInput) els.fromInput.value = AboutYou.app.state.profile?.username || '';
        if (els.toSelect) els.toSelect.value = '';
        if (els.messageInput) els.messageInput.value = '';
        if (els.modeLabel) els.modeLabel.textContent = 'CREATE TXT MESSAGE';
        if (els.draftBadge) els.draftBadge.textContent = '';

        updateCharCounter();
        renderMediaPreview();
        closeOptionsMenu();
    }

    function showEnvelopeStage() {
        const { envelopeStage, editorStage } = getElements();
        if (envelopeStage) envelopeStage.hidden = false;
        if (editorStage) editorStage.hidden = true;
        closeOptionsMenu();
        updateDraftShortcut();
    }

    function showEditorStage() {
        const { envelopeStage, editorStage } = getElements();
        if (envelopeStage) envelopeStage.hidden = true;
        if (editorStage) editorStage.hidden = false;
        syncReceivers();
        syncSenderDefault();
    }

    function openForReceiver(receiverId) {
        resetComposerFields();
        showEditorStage();
        syncReceivers(receiverId);
    }

    function loadDraft(draftMsg) {
        if (!draftMsg) return;
        const els = getElements();
        resetComposerFields();
        currentDraftId = draftMsg.id;
        els.fromInput.value = draftMsg.sender_name || (AboutYou.app.state.profile?.username || '');
        syncReceivers(draftMsg.receiver_id || '');
        els.messageInput.value = draftMsg.content || '';
        els.modeLabel.textContent = 'EDIT DRAFT';
        els.draftBadge.textContent = 'DRAFT';

        if (draftMsg.media_path) {
            existingMedia = {
                path: draftMsg.media_path,
                name: draftMsg.media_name,
                type: draftMsg.media_type,
                size: draftMsg.media_size
            };
        }

        updateCharCounter();
        renderMediaPreview();
        showEditorStage();
    }

    function openDraftPickerModal() {
        const drafts = (AboutYou.app.state.messages || []).filter((m) => m.status === 'draft');
        if (!drafts.length) return;
        if (drafts.length === 1) {
            loadDraft(drafts[0]);
            return;
        }

        const esc = AboutYou.utils.escapeHtml;
        const bodyHtml = `<div class="archive-list">` + drafts.map((d) => `
            <div class="archive-item" data-pick-draft="${esc(d.id)}">
                <div class="archive-item-main">
                    <div class="archive-item-title">TO: ${esc(d.receiver?.display_name || 'UNASSIGNED')} · ${esc(AboutYou.utils.formatDateTime(d.updated_at || d.created_at))}</div>
                    <div class="archive-item-snippet">${esc(d.content || d.media_name || '(media draft)')}</div>
                </div>
                <span class="btn btn-sm">LOAD</span>
            </div>
        `).join('') + `</div>`;

        const modalEl = AboutYou.ui.openModal({
            title: 'SAVED DRAFTS',
            bodyHtml,
            rightActionText: 'CLOSE'
        });

        modalEl.querySelectorAll('[data-pick-draft]').forEach((item) => {
            item.addEventListener('click', () => {
                const id = item.getAttribute('data-pick-draft');
                const found = drafts.find((d) => d.id === id);
                AboutYou.ui.closeModal();
                if (found) loadDraft(found);
            });
        });
    }

    function toggleOptionsMenu() {
        const { optionsMenu } = getElements();
        if (!optionsMenu) return;
        optionsMenu.hidden = !optionsMenu.hidden;
    }

    function closeOptionsMenu() {
        const { optionsMenu } = getElements();
        if (optionsMenu) optionsMenu.hidden = true;
    }

    async function persistMessage(targetStatus) {
        const els = getElements();
        const senderName = els.fromInput.value.trim();
        const receiverId = els.toSelect.value || null;
        const content = els.messageInput.value.trim();

        const hasExistingMedia = Boolean(existingMedia && !removeExistingMedia && existingMedia.path);
        const hasAnyMedia = Boolean(selectedFile || hasExistingMedia);

        if (!senderName) {
            await AboutYou.ui.showError('SENDER REQUIRED', 'Please enter a sender name in the FROM field.');
            return;
        }

        if (targetStatus === 'sent' && !receiverId) {
            await AboutYou.ui.showError('RECEIVER REQUIRED', 'Please select a receiver in the TO dropdown before sending.');
            return;
        }

        if (!content && !hasAnyMedia) {
            await AboutYou.ui.showError(
                'EMPTY MESSAGE',
                targetStatus === 'sent'
                    ? 'Write a message or insert media before sending.'
                    : 'Write something or attach media before saving a draft.'
            );
            return;
        }

        const userId = AboutYou.app.state.user.id;
        const client = AboutYou.supa.getClient();

        try {
            let mediaMeta = {
                media_path: hasExistingMedia ? existingMedia.path : '',
                media_name: hasExistingMedia ? existingMedia.name : '',
                media_type: hasExistingMedia ? existingMedia.type : '',
                media_size: hasExistingMedia ? existingMedia.size : 0
            };

            if (removeExistingMedia && existingMedia?.path) {
                await AboutYou.supa.removeMediaFile(existingMedia.path);
            }

            if (selectedFile) {
                AboutYou.ui.showLoading('UPLOADING MEDIA...', 'file', selectedFile.name);
                const uploaded = await AboutYou.supa.uploadMediaFile(userId, 'messages', selectedFile);
                mediaMeta = {
                    media_path: uploaded.path,
                    media_name: uploaded.name,
                    media_type: uploaded.type,
                    media_size: uploaded.size
                };
            }

            AboutYou.ui.showLoading(
                targetStatus === 'sent' ? 'SENDING MESSAGE...' : 'SAVING AS DRAFT...',
                'mailbox',
                targetStatus === 'sent' ? 'DELIVERING TEXT' : 'STORING DRAFT'
            );

            const payload = {
                user_id: userId,
                receiver_id: receiverId,
                sender_name: senderName,
                content,
                status: targetStatus,
                ...mediaMeta
            };

            if (currentDraftId) {
                const { error } = await client
                    .from('messages')
                    .update(payload)
                    .eq('id', currentDraftId)
                    .eq('user_id', userId);
                if (error) throw error;
            } else {
                const { error } = await client
                    .from('messages')
                    .insert(payload);
                if (error) throw error;
            }

            await AboutYou.app.refreshMessages();
            resetComposerFields();
            showEnvelopeStage();

            await AboutYou.ui.showSuccess(
                targetStatus === 'sent' ? 'MESSAGE SENT!' : 'DRAFT SAVED!',
                targetStatus === 'sent' ? 'AVAILABLE IN FEED AND PROFILE' : 'SAVED UNDER PROFILE > MY TEXTS',
                1400
            );
        } catch (err) {
            await AboutYou.ui.showError(
                targetStatus === 'sent' ? 'SEND FAILED' : 'SAVE FAILED',
                AboutYou.utils.extractErrorMessage(err)
            );
        }
    }

    async function handleClearAction() {
        closeOptionsMenu();
        const els = getElements();
        const hasContent = Boolean(
            els.messageInput.value.trim() ||
            selectedFile ||
            (existingMedia && !removeExistingMedia)
        );
        if (!hasContent) return;

        const ok = await AboutYou.ui.confirm('CLEAR MESSAGE?', 'Erase the current text and media?');
        if (!ok) return;

        els.messageInput.value = '';
        selectedFile = null;
        els.fileInput.value = '';
        if (existingMedia) {
            removeExistingMedia = true;
        }
        updateCharCounter();
        renderMediaPreview();
    }

    async function handleExitAction() {
        closeOptionsMenu();
        const els = getElements();
        const hasUnsaved = Boolean(els.messageInput.value.trim() || selectedFile);
        if (hasUnsaved) {
            const ok = await AboutYou.ui.confirm(
                'EXIT COMPOSER?',
                'Unsent changes will be discarded unless saved as draft.'
            );
            if (!ok) return;
        }
        resetComposerFields();
        showEnvelopeStage();
    }

    function init() {
        const els = getElements();
        if (!els.openBtn) return;

        els.openBtn.addEventListener('click', () => {
            resetComposerFields();
            showEditorStage();
        });

        if (els.openLatestDraftBtn) {
            els.openLatestDraftBtn.addEventListener('click', openDraftPickerModal);
        }

        if (els.quickReceiverBtn) {
            els.quickReceiverBtn.addEventListener('click', () => {
                AboutYou.receivers.openReceiverFormModal(null, (created) => {
                    if (created?.id) {
                        syncReceivers(created.id);
                    }
                });
            });
        }

        if (els.messageInput) {
            els.messageInput.addEventListener('input', updateCharCounter);
        }

        if (els.fileInput) {
            els.fileInput.addEventListener('change', () => {
                const file = els.fileInput.files?.[0];
                if (!file) return;
                if (file.size > AboutYou.supa.getMaxMediaBytes()) {
                    const mb = Math.round(AboutYou.supa.getMaxMediaBytes() / (1024 * 1024));
                    AboutYou.ui.showError('FILE TOO LARGE', `Maximum attachment size is ${mb} MB.`);
                    els.fileInput.value = '';
                    return;
                }
                selectedFile = file;
                removeExistingMedia = Boolean(existingMedia);
                renderMediaPreview();
            });
        }

        if (els.removeMediaBtn) {
            els.removeMediaBtn.addEventListener('click', () => {
                selectedFile = null;
                els.fileInput.value = '';
                if (existingMedia) removeExistingMedia = true;
                renderMediaPreview();
            });
        }

        if (els.optionsBtn) {
            els.optionsBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleOptionsMenu();
            });
        }

        if (els.exitBtn) {
            els.exitBtn.addEventListener('click', handleExitAction);
        }

        document.querySelectorAll('[data-compose-action]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const action = btn.getAttribute('data-compose-action');
                closeOptionsMenu();
                if (action === 'send') persistMessage('sent');
                else if (action === 'clear') handleClearAction();
                else if (action === 'draft') persistMessage('draft');
                else if (action === 'media') els.fileInput.click();
                else if (action === 'exit') handleExitAction();
            });
        });

        document.addEventListener('click', (e) => {
            if (els.optionsMenu && !els.optionsMenu.hidden) {
                if (!els.optionsMenu.contains(e.target) && e.target !== els.optionsBtn) {
                    closeOptionsMenu();
                }
            }
        });
    }

    AboutYou.compose = {
        init,
        syncReceivers,
        syncSenderDefault,
        updateDraftShortcut,
        openForReceiver,
        loadDraft
    };
})(window);
