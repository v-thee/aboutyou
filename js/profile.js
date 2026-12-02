/**
 * ABOUT YOU - Tab 5: PROFILE (Profile Editing, Media, Archives & Logout)
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    let activeSubtab = 'texts'; // 'texts' | 'pulses' | 'edit'
    let activeTextsFilter = 'sent'; // 'sent' | 'draft'

    function switchProfileSubtab(tab) {
        activeSubtab = tab;
        document.querySelectorAll('[data-profile-subtab]').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-profile-subtab') === tab);
        });

        document.getElementById('profilePanelTexts').hidden = tab !== 'texts';
        document.getElementById('profilePanelPulses').hidden = tab !== 'pulses';
        document.getElementById('profilePanelEdit').hidden = tab !== 'edit';
    }

    function renderTextsArchive() {
        const container = document.getElementById('profileTextsList');
        if (!container) return;

        const esc = AboutYou.utils.escapeHtml;
        const items = (AboutYou.app.state.messages || []).filter((m) => m.status === activeTextsFilter);

        if (!items.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <h4 class="empty-state-title">${activeTextsFilter === 'sent' ? 'NO SENT MESSAGES' : 'NO SAVED DRAFTS'}</h4>
                    <p class="empty-state-sub">${activeTextsFilter === 'sent' ? 'Messages you send will be archived here.' : 'Drafts saved from COMPOSE will appear here.'}</p>
                </div>
            `;
            return;
        }

        container.innerHTML = items.map((msg) => {
            const receiverName = msg.receiver?.display_name || 'UNASSIGNED';
            const snippet = msg.content || msg.media_name || '(media attachment)';
            return `
                <div class="archive-item" data-archive-msg="${esc(msg.id)}">
                    <div class="archive-item-main">
                        <div class="archive-item-title">
                            TO: ${esc(receiverName)} · ${esc(AboutYou.utils.formatDateTime(msg.created_at))} ${msg.media_path ? '· [MEDIA]' : ''}
                        </div>
                        <div class="archive-item-snippet">${esc(snippet)}</div>
                    </div>
                    <span class="btn btn-sm">${msg.status === 'draft' ? 'OPEN' : 'VIEW'}</span>
                </div>
            `;
        }).join('');

        container.querySelectorAll('[data-archive-msg]').forEach((row) => {
            row.addEventListener('click', () => {
                AboutYou.app.openMessageDetailModal(row.getAttribute('data-archive-msg'));
            });
        });
    }

    function renderPulsesArchive() {
        const container = document.getElementById('profilePulsesList');
        if (!container) return;

        const esc = AboutYou.utils.escapeHtml;
        const pulses = AboutYou.app.state.pulses || [];

        if (!pulses.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <h4 class="empty-state-title">NO PULSES ANSWERED YET</h4>
                    <p class="empty-state-sub">Your daily reflections from PULSE will be compiled here.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = pulses.map((p) => `
            <div class="archive-item" data-archive-pulse="${esc(p.id)}">
                <div class="archive-item-main">
                    <div class="archive-item-title">${esc(AboutYou.utils.formatDateShort(p.pulse_date))} · ${esc(p.question_text)}</div>
                    <div class="archive-item-snippet">${esc(p.answer)}</div>
                </div>
                <span class="btn btn-sm">READ</span>
            </div>
        `).join('');

        container.querySelectorAll('[data-archive-pulse]').forEach((row) => {
            row.addEventListener('click', () => {
                const entry = pulses.find((p) => p.id === row.getAttribute('data-archive-pulse'));
                if (entry && AboutYou.pulse) {
                    AboutYou.pulse.openPulseEntryModal(entry);
                }
            });
        });
    }

    function render() {
        const profile = AboutYou.app.state.profile;
        if (!profile) return;

        const signedUrls = AboutYou.app.state.signedUrls || {};
        const bannerImg = document.getElementById('profileBannerImg');
        const removeBannerBtn = document.getElementById('removeBannerBtn');
        const avatarImg = document.getElementById('profileAvatarImg');
        const avatarFallback = document.getElementById('profileAvatarFallback');
        const removeAvatarBtn = document.getElementById('removeAvatarBtn');

        const bannerUrl = profile.banner_path ? (signedUrls[profile.banner_path] || '') : '';
        if (bannerUrl) {
            bannerImg.src = bannerUrl;
            bannerImg.hidden = false;
            removeBannerBtn.hidden = false;
        } else {
            bannerImg.hidden = true;
            bannerImg.removeAttribute('src');
            removeBannerBtn.hidden = true;
        }

        const avatarUrl = profile.avatar_path ? (signedUrls[profile.avatar_path] || '') : '';
        if (avatarUrl) {
            avatarImg.src = avatarUrl;
            avatarImg.hidden = false;
            avatarFallback.hidden = true;
            removeAvatarBtn.hidden = false;
        } else {
            avatarImg.hidden = true;
            avatarImg.removeAttribute('src');
            avatarFallback.hidden = false;
            removeAvatarBtn.hidden = true;
        }

        document.getElementById('profileDisplayName').textContent = profile.display_name || profile.username;
        document.getElementById('profileUsernameHandle').textContent = `@${profile.username}`;
        const bioEl = document.getElementById('profileBioText');
        bioEl.textContent = profile.bio || 'No bio added yet.';
        bioEl.style.color = profile.bio ? 'var(--ink)' : 'var(--gray-mid)';

        const sentCount = (AboutYou.app.state.messages || []).filter((m) => m.status === 'sent').length;
        const pulseCount = (AboutYou.app.state.pulses || []).length;
        document.getElementById('statMessagesSent').textContent = String(sentCount);
        document.getElementById('statPulsesAnswered').textContent = String(pulseCount);

        // Pre-fill edit form
        document.getElementById('editDisplayName').value = profile.display_name || '';
        document.getElementById('editUsername').value = profile.username || '';
        document.getElementById('editBio').value = profile.bio || '';

        renderTextsArchive();
        renderPulsesArchive();
    }

    async function handleProfileAssetUpload(kind, file) {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            await AboutYou.ui.showError('INVALID IMAGE', 'Please select an image file.');
            return;
        }

        const profile = AboutYou.app.state.profile;
        const userId = AboutYou.app.state.user.id;
        const client = AboutYou.supa.getClient();
        const folder = kind === 'banner' ? 'banners' : 'avatars';
        const pathField = kind === 'banner' ? 'banner_path' : 'avatar_path';

        AboutYou.ui.showLoading('UPLOADING MEDIA...', 'file', file.name);
        try {
            const oldPath = profile[pathField];
            const uploaded = await AboutYou.supa.uploadMediaFile(userId, folder, file);

            const { data, error } = await client
                .from('profiles')
                .update({ [pathField]: uploaded.path })
                .eq('id', userId)
                .select('*')
                .single();

            if (error) throw error;

            if (oldPath) {
                await AboutYou.supa.removeMediaFile(oldPath);
            }

            AboutYou.app.state.profile = data;
            await AboutYou.app.refreshSignedUrls();
            render();
            await AboutYou.ui.showSuccess('MEDIA UPLOADED!', kind.toUpperCase() + ' UPDATED', 1200);
        } catch (err) {
            await AboutYou.ui.showError('UPLOAD FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    async function handleRemoveProfileAsset(kind) {
        const profile = AboutYou.app.state.profile;
        const userId = AboutYou.app.state.user.id;
        const pathField = kind === 'banner' ? 'banner_path' : 'avatar_path';
        const oldPath = profile[pathField];
        if (!oldPath) return;

        const ok = await AboutYou.ui.confirm(`REMOVE ${kind.toUpperCase()}?`, 'Reset back to default?');
        if (!ok) return;

        AboutYou.ui.showLoading('UPDATING PROFILE...', 'alert', '');
        try {
            const client = AboutYou.supa.getClient();
            await AboutYou.supa.removeMediaFile(oldPath);

            const { data, error } = await client
                .from('profiles')
                .update({ [pathField]: '' })
                .eq('id', userId)
                .select('*')
                .single();

            if (error) throw error;

            AboutYou.app.state.profile = data;
            await AboutYou.app.refreshSignedUrls();
            render();
            await AboutYou.ui.showSuccess('PROFILE UPDATED!', '', 1100);
        } catch (err) {
            await AboutYou.ui.showError('UPDATE FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    async function handleSaveProfile(event) {
        event.preventDefault();
        const displayName = document.getElementById('editDisplayName').value.trim();
        const username = document.getElementById('editUsername').value.trim().toLowerCase();
        const bio = document.getElementById('editBio').value.trim();

        if (!displayName) {
            await AboutYou.ui.showError('NAME REQUIRED', 'Display name cannot be empty.');
            return;
        }
        if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
            await AboutYou.ui.showError('INVALID USERNAME', 'Username must be 3-24 characters (a-z, 0-9, _ or .).');
            return;
        }

        const userId = AboutYou.app.state.user.id;
        const currentUsername = AboutYou.app.state.profile.username;
        const client = AboutYou.supa.getClient();

        AboutYou.ui.showLoading('UPDATING PROFILE...', 'envelope', '@' + username);
        try {
            if (username !== currentUsername) {
                const { data: available, error: availErr } = await client.rpc('is_username_available', {
                    p_username: username,
                    p_exclude_user_id: userId
                });
                if (availErr) throw availErr;
                if (!available) {
                    throw new Error(`The username "@${username}" is already taken.`);
                }
            }

            const { data, error } = await client
                .from('profiles')
                .update({
                    display_name: displayName,
                    username,
                    bio
                })
                .eq('id', userId)
                .select('*')
                .single();

            if (error) throw error;

            AboutYou.app.state.profile = data;
            AboutYou.app.renderAllViews();
            await AboutYou.ui.showSuccess('PROFILE UPDATED!', '@' + username, 1300);
        } catch (err) {
            await AboutYou.ui.showError('UPDATE FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    async function handleChangePassword(event) {
        event.preventDefault();
        const newPw = document.getElementById('editNewPassword').value;
        const confirmPw = document.getElementById('editConfirmPassword').value;

        if (newPw.length < 6) {
            await AboutYou.ui.showError('PASSWORD TOO SHORT', 'Password must be at least 6 characters.');
            return;
        }
        if (newPw !== confirmPw) {
            await AboutYou.ui.showError('PASSWORD MISMATCH', 'New password and confirmation do not match.');
            return;
        }

        AboutYou.ui.showLoading('UPDATING PASSWORD...', 'alert', 'SECURING ACCOUNT');
        try {
            const client = AboutYou.supa.getClient();
            const { error } = await client.auth.updateUser({ password: newPw });
            if (error) throw error;

            document.getElementById('editNewPassword').value = '';
            document.getElementById('editConfirmPassword').value = '';
            await AboutYou.ui.showSuccess('PASSWORD UPDATED!', '', 1300);
        } catch (err) {
            await AboutYou.ui.showError('PASSWORD UPDATE FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    async function handleLogout() {
        const ok = await AboutYou.ui.confirm('LOG OUT?', 'Return to the ABOUT YOU landing page?');
        if (!ok) return;

        AboutYou.ui.showLoading('LOGGING OUT...', 'mailbox', 'CLOSING SESSION');
        try {
            const client = AboutYou.supa.getClient();
            const { error } = await client.auth.signOut();
            if (error) throw error;
            global.location.replace('index.html');
        } catch (err) {
            await AboutYou.ui.showError('LOGOUT FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    function init() {
        document.querySelectorAll('[data-profile-subtab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                switchProfileSubtab(btn.getAttribute('data-profile-subtab'));
            });
        });

        document.querySelectorAll('[data-texts-filter]').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeTextsFilter = btn.getAttribute('data-texts-filter') || 'sent';
                document.querySelectorAll('[data-texts-filter]').forEach((b) => {
                    b.classList.toggle('is-active', b === btn);
                });
                renderTextsArchive();
            });
        });

        const bannerBtn = document.getElementById('uploadBannerBtn');
        const bannerInput = document.getElementById('bannerFileInput');
        const removeBannerBtn = document.getElementById('removeBannerBtn');

        bannerBtn.addEventListener('click', () => bannerInput.click());
        bannerInput.addEventListener('change', () => {
            const f = bannerInput.files?.[0];
            bannerInput.value = '';
            if (f) handleProfileAssetUpload('banner', f);
        });
        removeBannerBtn.addEventListener('click', () => handleRemoveProfileAsset('banner'));

        const avatarBtn = document.getElementById('uploadAvatarBtn');
        const avatarInput = document.getElementById('avatarFileInput');
        const removeAvatarBtn = document.getElementById('removeAvatarBtn');

        avatarBtn.addEventListener('click', () => avatarInput.click());
        avatarInput.addEventListener('change', () => {
            const f = avatarInput.files?.[0];
            avatarInput.value = '';
            if (f) handleProfileAssetUpload('avatar', f);
        });
        removeAvatarBtn.addEventListener('click', () => handleRemoveProfileAsset('avatar'));

        document.getElementById('saveProfileForm').addEventListener('submit', handleSaveProfile);
        document.getElementById('changePasswordForm').addEventListener('submit', handleChangePassword);
        document.getElementById('logoutBtn').addEventListener('click', handleLogout);
    }

    AboutYou.profile = {
        init,
        render,
        switchProfileSubtab
    };
})(window);
