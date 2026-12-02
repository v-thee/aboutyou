/**
 * ABOUT YOU - Public Landing, Login & Registration Controller
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    function showInlineNotice(message, isError = false) {
        const noticeEl = document.getElementById('authNotice');
        if (!noticeEl) return;
        noticeEl.textContent = message;
        noticeEl.className = isError ? 'retro-notice retro-notice-error' : 'retro-notice';
        noticeEl.hidden = false;
    }

    function clearInlineNotice() {
        const noticeEl = document.getElementById('authNotice');
        if (!noticeEl) return;
        noticeEl.textContent = '';
        noticeEl.hidden = true;
    }

    function wirePasswordToggles() {
        document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const targetId = btn.getAttribute('data-toggle-password');
                const input = document.getElementById(targetId);
                if (!input) return;
                const isHidden = input.type === 'password';
                input.type = isHidden ? 'text' : 'password';
                btn.textContent = isHidden ? 'HIDE' : 'SHOW';
            });
        });
    }

    async function redirectIfAuthenticated() {
        if (!AboutYou.supa.isConfigured()) return;
        try {
            const client = AboutYou.supa.getClient();
            const { data } = await client.auth.getSession();
            if (data && data.session) {
                global.location.replace('app.html');
            }
        } catch (err) {
            console.warn('Session check warning:', err.message);
        }
    }

    async function handleLoginSubmit(event) {
        event.preventDefault();
        clearInlineNotice();

        const identifier = document.getElementById('loginIdentifier').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!identifier) {
            showInlineNotice('Please enter your username or email address.', true);
            return;
        }
        if (!password) {
            showInlineNotice('Please enter your password.', true);
            return;
        }
        if (!AboutYou.supa.isConfigured()) {
            await AboutYou.ui.showError(
                'CONFIG REQUIRED',
                'Please enter your Supabase URL and Publishable Key in js/config.js first.'
            );
            return;
        }

        const submitBtn = document.getElementById('loginSubmitBtn');
        submitBtn.disabled = true;
        AboutYou.ui.showLoading('LOGGING IN...', 'mailbox', 'VERIFYING CREDENTIALS');

        try {
            const client = AboutYou.supa.getClient();
            let emailToUse = identifier;

            if (!identifier.includes('@')) {
                const { data: resolvedEmail, error: rpcError } = await client.rpc('get_login_email', {
                    p_identifier: identifier
                });
                if (rpcError) {
                    throw new Error('Could not verify username. Check that sql/supabase_setup.sql was run.');
                }
                if (!resolvedEmail) {
                    throw new Error('No account found with that username.');
                }
                emailToUse = resolvedEmail;
            }

            const { data, error } = await client.auth.signInWithPassword({
                email: emailToUse,
                password
            });

            if (error) {
                throw error;
            }
            if (!data || !data.session) {
                throw new Error('Login did not return an active session. Please confirm your email first.');
            }

            await AboutYou.ui.showSuccess('WELCOME BACK!', 'OPENING YOUR FEED...', 1100);
            global.location.replace('app.html#feed');
        } catch (err) {
            AboutYou.ui.hideOverlay();
            const msg = AboutYou.utils.extractErrorMessage(err, 'Invalid login credentials.');
            showInlineNotice(msg, true);
            await AboutYou.ui.showError('LOGIN FAILED', msg);
        } finally {
            submitBtn.disabled = false;
        }
    }

    async function handleRegisterSubmit(event) {
        event.preventDefault();
        clearInlineNotice();

        const displayName = document.getElementById('regDisplayName').value.trim();
        const rawUsername = document.getElementById('regUsername').value.trim();
        const username = rawUsername.toLowerCase();
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPassword').value;
        const confirmPassword = document.getElementById('regConfirmPassword').value;

        if (!displayName) {
            showInlineNotice('Display name is required.', true);
            return;
        }
        if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
            showInlineNotice('Username must be 3-24 characters using only letters, numbers, _ or .', true);
            return;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showInlineNotice('Please enter a valid email address.', true);
            return;
        }
        if (password.length < 6) {
            showInlineNotice('Password must be at least 6 characters long.', true);
            return;
        }
        if (password !== confirmPassword) {
            showInlineNotice('Passwords do not match.', true);
            return;
        }
        if (!AboutYou.supa.isConfigured()) {
            await AboutYou.ui.showError(
                'CONFIG REQUIRED',
                'Please enter your Supabase URL and Publishable Key in js/config.js first.'
            );
            return;
        }

        const submitBtn = document.getElementById('registerSubmitBtn');
        submitBtn.disabled = true;
        AboutYou.ui.showLoading('CREATING ACCOUNT...', 'envelope', 'CHECKING AVAILABILITY');

        try {
            const client = AboutYou.supa.getClient();

            // Check duplicate username cleanly before creating auth user
            const { data: available, error: availError } = await client.rpc('is_username_available', {
                p_username: username
            });

            if (availError) {
                throw new Error('Could not check username availability. Ensure sql/supabase_setup.sql is installed.');
            }
            if (!available) {
                throw new Error(`The username "@${username}" is already taken.`);
            }

            const emailRedirectTo = new URL('login.html', global.location.href).toString();
            const { data, error } = await client.auth.signUp({
                email,
                password,
                options: {
                    emailRedirectTo,
                    data: {
                        username,
                        display_name: displayName
                    }
                }
            });

            if (error) {
                throw error;
            }

            // Supabase returns an obfuscated user with empty identities if email already exists
            if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                throw new Error('An account with this email address already exists.');
            }

            if (data?.session && data?.user) {
                // Ensure profile exists immediately when email confirmation is disabled
                const { error: profileErr } = await client
                    .from('profiles')
                    .upsert(
                        {
                            id: data.user.id,
                            username,
                            display_name: displayName
                        },
                        { onConflict: 'id' }
                    );

                if (profileErr) {
                    throw profileErr;
                }

                await AboutYou.ui.showSuccess('ACCOUNT CREATED!', 'ENTERING ABOUT YOU...', 1200);
                global.location.replace('app.html#feed');
                return;
            }

            // Email confirmation is enabled on the Supabase project
            AboutYou.ui.hideOverlay();
            document.getElementById('registerForm').hidden = true;
            const confirmBox = document.getElementById('confirmSuccessBox');
            document.getElementById('confirmEmailTarget').textContent = email;
            confirmBox.hidden = false;
            await AboutYou.ui.showSuccess(
                'ACCOUNT CREATED!',
                'CHECK YOUR EMAIL TO CONFIRM BEFORE LOGGING IN.',
                0
            );
        } catch (err) {
            AboutYou.ui.hideOverlay();
            const msg = AboutYou.utils.extractErrorMessage(err, 'Registration failed.');
            showInlineNotice(msg, true);
            await AboutYou.ui.showError('REGISTRATION FAILED', msg);
        } finally {
            submitBtn.disabled = false;
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const page = document.body.getAttribute('data-page');
        wirePasswordToggles();

        if (page === 'landing' || page === 'login' || page === 'register') {
            redirectIfAuthenticated();
        }

        if (page === 'login') {
            document.getElementById('loginForm').addEventListener('submit', handleLoginSubmit);
        }

        if (page === 'register') {
            document.getElementById('registerForm').addEventListener('submit', handleRegisterSubmit);
        }
    });
})(window);
