/**
 * ABOUT YOU - Tab 4: PULSE (Daily Reflection Question & Archive)
 */
(function (global) {
    'use strict';

    const AboutYou = global.AboutYou = global.AboutYou || {};

    function openPulseEntryModal(entry) {
        const esc = AboutYou.utils.escapeHtml;
        const bodyHtml = `
            <div style="border:2px solid #000;background:#ececec;padding:16px;">
                <div style="font-size:17px;color:#444;border-bottom:1px solid #000;padding-bottom:6px;margin-bottom:12px;">
                    ${esc(AboutYou.utils.formatDateShort(entry.pulse_date))} · QUESTION #${Number(entry.question_index) + 1}
                </div>
                <h4 style="margin:0 0 12px;font-size:24px;font-weight:400;">${esc(entry.question_text)}</h4>
                <p style="margin:0;font-size:21px;white-space:pre-wrap;word-break:break-word;">${esc(entry.answer)}</p>
            </div>
        `;
        AboutYou.ui.openModal({
            title: 'PULSE ENTRY',
            bodyHtml,
            rightActionText: 'CLOSE'
        });
    }

    function render() {
        const dateLabel = document.getElementById('pulseDateLabel');
        const dayLabel = document.getElementById('pulseDayLabel');
        const questionEl = document.getElementById('pulseQuestionText');
        const answerInput = document.getElementById('pulseAnswerInput');
        const saveBtn = document.getElementById('pulseSaveBtn');
        const statusNote = document.getElementById('pulseStatusNote');
        const historyList = document.getElementById('pulseHistoryList');

        if (!questionEl || !historyList) return;

        const today = AboutYou.questions.getQuestionForDate(new Date());
        const pulses = AboutYou.app.state.pulses || [];
        const todayEntry = pulses.find((p) => p.pulse_date === today.dateStr);

        dateLabel.textContent = AboutYou.utils.formatDateShort(today.dateStr);
        dayLabel.textContent = `DAY ${today.dayNumber} / ${today.total}`;
        questionEl.textContent = today.text;

        if (todayEntry) {
            answerInput.value = todayEntry.answer;
            saveBtn.textContent = 'UPDATE';
            statusNote.textContent = 'TODAY SAVED · YOU CAN EDIT YOUR ENTRY';
        } else {
            if (!answerInput.dataset.dirty) {
                answerInput.value = '';
            }
            saveBtn.textContent = 'SAVE';
            statusNote.textContent = 'ONE ENTRY PER DAY';
        }

        const esc = AboutYou.utils.escapeHtml;
        if (!pulses.length) {
            historyList.innerHTML = `
                <div class="empty-state">
                    <div>${AboutYou.ui.ICONS.heart}</div>
                    <h4 class="empty-state-title">NO PULSE ENTRIES YET</h4>
                    <p class="empty-state-sub">Answer today's prompt above to start your archive.</p>
                </div>
            `;
            return;
        }

        historyList.innerHTML = pulses.map((entry) => `
            <article class="pulse-entry-card" data-pulse-id="${esc(entry.id)}">
                <div class="pulse-entry-date">
                    ${esc(AboutYou.utils.formatDateShort(entry.pulse_date))}${entry.pulse_date === today.dateStr ? ' · TODAY' : ''}
                </div>
                <div class="pulse-entry-q">${esc(entry.question_text)}</div>
                <div class="pulse-entry-a">${esc(entry.answer)}</div>
            </article>
        `).join('');

        historyList.querySelectorAll('[data-pulse-id]').forEach((card) => {
            card.addEventListener('click', () => {
                const entry = pulses.find((p) => p.id === card.getAttribute('data-pulse-id'));
                if (entry) openPulseEntryModal(entry);
            });
        });
    }

    async function handlePulseSubmit(event) {
        event.preventDefault();
        const answerInput = document.getElementById('pulseAnswerInput');
        const answer = answerInput.value.trim();

        if (!answer) {
            await AboutYou.ui.showError('ANSWER REQUIRED', 'Write a short reflection before saving your pulse.');
            return;
        }

        const today = AboutYou.questions.getQuestionForDate(new Date());
        const userId = AboutYou.app.state.user.id;
        const client = AboutYou.supa.getClient();

        AboutYou.ui.showLoading('SAVING PULSE...', 'heart', today.dateStr);
        try {
            const { error } = await client
                .from('pulses')
                .upsert(
                    {
                        user_id: userId,
                        pulse_date: today.dateStr,
                        question_index: today.index,
                        question_text: today.text,
                        answer
                    },
                    { onConflict: 'user_id,pulse_date' }
                );

            if (error) throw error;

            delete answerInput.dataset.dirty;
            await AboutYou.app.refreshPulses();
            await AboutYou.ui.showSuccess('PULSE SAVED!', AboutYou.utils.formatDateShort(today.dateStr), 1300);
        } catch (err) {
            await AboutYou.ui.showError('SAVE FAILED', AboutYou.utils.extractErrorMessage(err));
        }
    }

    function init() {
        const form = document.getElementById('pulseForm');
        const answerInput = document.getElementById('pulseAnswerInput');
        if (answerInput) {
            answerInput.addEventListener('input', () => {
                answerInput.dataset.dirty = '1';
            });
        }
        if (form) {
            form.addEventListener('submit', handlePulseSubmit);
        }
    }

    AboutYou.pulse = {
        init,
        render,
        openPulseEntryModal
    };
})(window);
