document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('questionContent')) initExam();
    if (document.getElementById('solutionsContainer')) initResult();
});

function renderMath(el) {
    if (el && typeof renderMathInElement === 'function') {
        renderMathInElement(el, {
            delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '$', right: '$', display: false }
            ],
            throwOnError: false
        });
    }
}

function getExplanationField(q) {
    if (!q || typeof q !== 'object') return '';
    const val =
        q.explanation ??
        q.vyakhya ??
        q.explain ??
        q.solution ??
        q.exp ??
        q.rationale ??
        q.note ??
        '';
    if (typeof val === 'string') return val.trim();
    if (val && typeof val === 'object') {
        return String(val.hi || val.text || val.content || '').trim();
    }
    return '';
}

function getCorrectIndex(q) {
    if (!q || typeof q !== 'object') return -1;
    if (typeof q.correctIndex === 'number') return q.correctIndex;
    if (typeof q.answerIndex === 'number') return q.answerIndex;

    const ans = q.answer ?? q.correctAnswer ?? q.correct ?? '';
    if (typeof ans === 'number') return ans;

    const str = String(ans).trim().toUpperCase();
    const letters = ['A', 'B', 'C', 'D', 'E'];
    const letterIdx = letters.indexOf(str);
    if (letterIdx !== -1) return letterIdx;

    if (Array.isArray(q.options)) {
        return q.options.findIndex(opt => String(opt).trim() === String(ans).trim());
    }
    return -1;
}

// ================= परीक्षा स्क्रीन लॉजिक =================
async function initExam() {
    const params = new URLSearchParams(window.location.search);
    const setFile = params.get('set') || 'set1.jsonl';
    const durationMins = parseInt(params.get('time')) || 150;
    const selectedCount = parseInt(params.get('count') || params.get('limit') || '0', 10);
    const title = params.get('title') || 'Mega Test Series';

    const examTitleEl = document.getElementById('examTitle');
    if (examTitleEl) examTitleEl.textContent = title;

    let questions = [];
    try {
        const safeFile = setFile.replace(/^(\.\.\/)+/, '');
        const url = safeFile.startsWith('data/') ? safeFile : `data/${safeFile}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        questions = text
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(l => l.length > 0)
            .map(l => JSON.parse(l));

        if (selectedCount > 0) {
            questions = questions.slice(0, selectedCount);
        }
    } catch (e) {
        document.getElementById('questionContent').textContent =
            'डेटा लोड नहीं हो सका। कृपया data/' + setFile + ' फाइल जांचें।';
        return;
    }

    if (!questions.length) {
        document.getElementById('questionContent').textContent = 'इस फ़ाइल में कोई प्रश्न नहीं मिला।';
        return;
    }

    let currentIdx = 0;
    let isFinished = false;
    let state = questions.map(() => ({
        selected: null,
        visited: false,
        marked: false
    }));

    const qNumBox = document.getElementById('qNumBadge');
    const subjectName = document.getElementById('subjectName');
    const qContent = document.getElementById('questionContent');
    const optionsList = document.getElementById('optionsList');
    const qCounterText = document.getElementById('qCounterText');
    const progressBar = document.getElementById('progressBar');
    const markBtn = document.getElementById('markReviewBtn');
    const markBtnText = document.getElementById('markBtnText');
    const nextBtn = document.getElementById('nextBtn');

    // व्याख्या बॉक्स (HTML में मौजूद हो तो उसका उपयोग, वरना q-card के अंदर बनाएं)
    let expBox = document.getElementById('explanationBox');
    let expStatus = document.getElementById('explanationStatus');
    let expText = document.getElementById('explanationText');

    if (!expBox && optionsList && optionsList.parentElement) {
        expBox = document.createElement('div');
        expBox.id = 'explanationBox';
        expBox.className = 'explanation-box hidden';
        expBox.style.cssText =
            'margin-top:14px;padding:12px 14px;border-radius:10px;border-left:4px solid #0f766e;background:#f0fdfa;color:#111827;';

        expStatus = document.createElement('div');
        expStatus.id = 'explanationStatus';
        expStatus.style.cssText = 'font-weight:700;margin-bottom:6px;color:#0f766e;';

        expText = document.createElement('div');
        expText.id = 'explanationText';
        expText.style.cssText = 'font-size:0.95rem;white-space:pre-line;';

        expBox.appendChild(expStatus);
        expBox.appendChild(expText);
        optionsList.parentElement.appendChild(expBox);
    }

    function updateExplanation(q, st) {
        if (!expBox || !expStatus || !expText) return;

        if (st.selected === null || st.selected === undefined) {
            expBox.classList.add('hidden');
            expBox.style.display = 'none';
            expText.textContent = '';
            return;
        }

        const letters = ['A', 'B', 'C', 'D', 'E'];
        const cIdx = getCorrectIndex(q);
        const correctLabel = cIdx >= 0 ? (letters[cIdx] || String(cIdx + 1)) : '';
        const detail = getExplanationField(q);

        expStatus.textContent = correctLabel
            ? `सही उत्तर: ${correctLabel} — व्याख्या`
            : 'सही उत्तर एवं व्याख्या';
        expText.textContent = detail || 'इस प्रश्न के लिए व्याख्या उपलब्ध नहीं है।';

        expBox.classList.remove('hidden');
        expBox.style.display = 'block';
        renderMath(expBox);
    }

    function updateNextFinishButton() {
        if (!nextBtn) return;
        const isLast = currentIdx >= questions.length - 1;
        if (isLast) {
            nextBtn.textContent = 'Finish';
            nextBtn.dataset.mode = 'finish';
        } else {
            nextBtn.innerHTML = 'Next &gt;';
            nextBtn.dataset.mode = 'next';
        }
    }

    function renderQuestion() {
        const q = questions[currentIdx];
        const st = state[currentIdx];
        st.visited = true;

        qNumBox.textContent = currentIdx + 1;
        subjectName.textContent = q.subject || q.विषय || 'सामान्य';
        qCounterText.textContent = `Question ${currentIdx + 1} of ${questions.length}`;
        progressBar.style.width = `${((currentIdx + 1) / questions.length) * 100}%`;

        // मार्क बटन की स्थिति
        if (st.marked) {
            markBtn.classList.add('marked');
            markBtnText.textContent = 'Marked';
        } else {
            markBtn.classList.remove('marked');
            markBtnText.textContent = 'Mark';
        }

        // प्रश्न और टेबल लोड करें
        qContent.innerHTML = q.question || q.प्रश्न || '';

        // विकल्प A, B, C, D लोड करें
        const letters = ['A', 'B', 'C', 'D', 'E'];
        const opts = Array.isArray(q.options) ? q.options : [];
        optionsList.innerHTML = '';

        opts.forEach((opt, idx) => {
            const card = document.createElement('div');
            card.className = `opt-card ${st.selected === idx ? 'selected' : ''}`;
            card.innerHTML = `
                <div class="opt-letter">${letters[idx] || idx + 1}</div>
                <div class="opt-text">${opt}</div>
            `;
            card.onclick = () => {
                // दोबारा क्लिक करने पर अनसेलेक्ट या नया सेलेक्ट
                st.selected = (st.selected === idx) ? null : idx;
                renderQuestion();
            };
            optionsList.appendChild(card);
        });

        updateExplanation(q, st);
        updateNextFinishButton();

        // गणित के सूत्रों को रेंडर करें
        renderMath(qContent);
        renderMath(optionsList);
    }

    // नेविगेशन बटन
    document.getElementById('prevBtn').onclick = () => {
        if (currentIdx > 0) {
            currentIdx--;
            renderQuestion();
        }
    };

    nextBtn.onclick = () => {
        if (currentIdx < questions.length - 1) {
            currentIdx++;
            renderQuestion();
        } else {
            finishExam();
        }
    };

    markBtn.onclick = () => {
        state[currentIdx].marked = !state[currentIdx].marked;
        renderQuestion();
    };

    // 'Your paper' पॉप-अप ड्रॉअर
    const overlay = document.getElementById('paletteOverlay');
    const grid = document.getElementById('paletteGrid');

    document.getElementById('openPaletteBtn').onclick = () => {
        let ans = 0, notAns = 0, notVis = 0, rev = 0;
        grid.innerHTML = '';

        state.forEach((st, idx) => {
            let cls = 'grid-not-visited';
            if (st.marked) {
                cls = 'grid-review';
                rev++;
            } else if (st.selected !== null) {
                cls = 'grid-answered';
                ans++;
            } else if (st.visited) {
                cls = 'grid-not-answered';
                notAns++;
            } else {
                notVis++;
            }

            const btn = document.createElement('div');
            btn.className = `grid-num ${cls} ${idx === currentIdx ? 'current' : ''}`;
            btn.textContent = idx + 1;
            btn.onclick = () => {
                currentIdx = idx;
                overlay.classList.add('hidden');
                renderQuestion();
            };
            grid.appendChild(btn);
        });

        document.getElementById('cntAnswered').textContent = ans;
        document.getElementById('cntNotAnswered').textContent = notAns;
        document.getElementById('cntNotVisited').textContent = notVis;
        document.getElementById('cntReview').textContent = rev;

        overlay.classList.remove('hidden');
    };

    document.getElementById('closePaletteBtn').onclick = () => overlay.classList.add('hidden');
    overlay.onclick = (e) => {
        if (e.target === overlay) overlay.classList.add('hidden');
    };

    // सबमिट और टाइमर
    function finishExam() {
        if (isFinished) return;
        isFinished = true;
        clearInterval(timerInt);
        localStorage.setItem('qwikTestResult', JSON.stringify({ title, questions, state }));
        window.location.replace('result.html');
    }

    document.getElementById('finishBtn').onclick = () => {
        if (confirm('क्या आप वाकई परीक्षा समाप्त (Finish) करना चाहते हैं?')) {
            finishExam();
        }
    };

    let secsLeft = durationMins * 60;
    const timerDisplay = document.getElementById('timerDisplay');
    const timerInt = setInterval(() => {
        const hrs = Math.floor(secsLeft / 3600);
        const mins = Math.floor((secsLeft % 3600) / 60);
        const secs = secsLeft % 60;
        timerDisplay.textContent =
            `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

        if (secsLeft <= 0) {
            alert('समय समाप्त! आपकी परीक्षा स्वतः सबमिट हो रही है।');
            finishExam();
        }
        secsLeft--;
    }, 1000);

    renderQuestion();
}

// ================= रिज़ल्ट पेज लॉजिक =================
function initResult() {
    const saved = localStorage.getItem('qwikTestResult');
    if (!saved) {
        document.getElementById('solutionsContainer').innerHTML = '<p>कोई परिणाम उपलब्ध नहीं है।</p>';
        return;
    }

    const { title, questions, state } = JSON.parse(saved);
    document.getElementById('resExamTitle').textContent = `${title} - परिणाम`;

    let correct = 0, incorrect = 0, unattempted = 0;
    const subjMap = {};

    questions.forEach((q, idx) => {
        const sel = state[idx]?.selected ?? null;
        const cIdx = getCorrectIndex(q);
        const subj = q.subject || q.विषय || 'सामान्य';
        if (!subjMap[subj]) subjMap[subj] = { total: 0, correct: 0, incorrect: 0, unattempted: 0 };
        subjMap[subj].total++;

        if (sel === null) {
            unattempted++;
            subjMap[subj].unattempted++;
        } else if (sel === cIdx) {
            correct++;
            subjMap[subj].correct++;
        } else {
            incorrect++;
            subjMap[subj].incorrect++;
        }
    });

    const attempted = correct + incorrect;
    const acc = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    document.getElementById('totalScore').textContent = `${correct} / ${questions.length}`;
    document.getElementById('correctCount').textContent = correct;
    document.getElementById('incorrectCount').textContent = incorrect;
    document.getElementById('unattemptedCount').textContent = unattempted;
    document.getElementById('accuracyRate').textContent = `${acc}%`;

    const tbody = document.getElementById('subjectBreakdownBody');
    tbody.innerHTML = '';
    Object.keys(subjMap).forEach(s => {
        const d = subjMap[s];
        tbody.innerHTML += `
            <tr>
                <td>${s}</td>
                <td>${d.total}</td>
                <td style="color:#0f766e;font-weight:bold;">${d.correct}</td>
                <td style="color:#dc2626;font-weight:bold;">${d.incorrect}</td>
                <td>${d.unattempted}</td>
            </tr>
        `;
    });

    const solBox = document.getElementById('solutionsContainer');
    function drawSolutions(filter) {
        solBox.innerHTML = '';
        const letters = ['A', 'B', 'C', 'D', 'E'];

        questions.forEach((q, idx) => {
            const sel = state[idx]?.selected ?? null;
            const cIdx = getCorrectIndex(q);
            let type = 'unattempted';
            if (sel !== null) type = (sel === cIdx) ? 'correct' : 'incorrect';
            if (filter !== 'all' && filter !== type) return;

            const item = document.createElement('div');
            item.className = 'sol-item';

            const opts = Array.isArray(q.options) ? q.options : [];
            const optsHtml = opts.map((o, oIdx) => {
                let cls = 'sol-choice';
                if (oIdx === cIdx) cls += ' correct-ans';
                else if (oIdx === sel) cls += ' wrong-ans';
                return `<div class="${cls}"><strong>${letters[oIdx] || oIdx + 1}.</strong> ${o}</div>`;
            }).join('');

            const expVal = getExplanationField(q);
            item.innerHTML = `
                <div style="font-weight:600;margin-bottom:8px;white-space:pre-line;">प्रश्न ${idx + 1} (${q.subject || q.विषय || 'सामान्य'}): ${q.question || q.प्रश्न || ''}</div>
                ${optsHtml}
                <div class="exp-note"><strong>व्याख्या:</strong> ${expVal || 'व्याख्या उपलब्ध नहीं है।'}</div>
            `;
            solBox.appendChild(item);
        });
        renderMath(solBox);
    }

    document.querySelectorAll('.f-pill').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.f-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            drawSolutions(btn.dataset.filter);
        };
    });

    drawSolutions('all');
}
