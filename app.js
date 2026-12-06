document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('questionContent')) initExam();
    if (document.getElementById('solutionsContainer')) initResult();
});

function renderMath(el) {
    if (typeof renderMathInElement === 'function') {
        renderMathInElement(el, {
            delimiters: [
                { left: '$$', right: '$$', display: true },
                { left: '$', right: '$', display: false }
            ],
            throwOnError: false
        });
    }
}

// ================= परीक्षा स्क्रीन लॉजिक =================
async function initExam() {
    const params = new URLSearchParams(window.location.search);
    const setFile = params.get('set') || 'set1.jsonl';
    const durationMins = parseInt(params.get('time')) || 150;
    const title = params.get('title') || 'Mega Test Series';

    document.getElementById('examTitle').textContent = title;

    let questions = [];
    try {
        const res = await fetch(`data/${setFile}`);
        const text = await res.text();
        questions = text
            .split('\n')
            .map(l => l.trim())
            .filter(l => l.length > 0)
            .map(l => JSON.parse(l));
    } catch (e) {
        document.getElementById('questionContent').textContent = 'डेटा लोड नहीं हो सका। कृपया data/' + setFile + ' फाइल जांचें।';
        return;
    }

    let currentIdx = 0;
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

    function renderQuestion() {
        const q = questions[currentIdx];
        const st = state[currentIdx];
        st.visited = true;

        qNumBox.textContent = currentIdx + 1;
        subjectName.textContent = q.subject || 'सामान्य';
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
        qContent.innerHTML = q.question;

        // विकल्प A, B, C, D लोड करें
        const letters = ['A', 'B', 'C', 'D'];
        optionsList.innerHTML = '';
        q.options.forEach((opt, idx) => {
            const card = document.createElement('div');
            card.className = `opt-card ${st.selected === idx ? 'selected' : ''}`;
            card.innerHTML = `
                <div class="opt-letter">${letters[idx]}</div>
                <div class="opt-text">${opt}</div>
            `;
            card.onclick = () => {
                // दोबारा क्लिक करने पर अनसेलेक्ट या नया सेलेक्ट
                st.selected = (st.selected === idx) ? null : idx;
                renderQuestion();
            };
            optionsList.appendChild(card);
        });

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

    document.getElementById('nextBtn').onclick = () => {
        if (currentIdx < questions.length - 1) {
            currentIdx++;
            renderQuestion();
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
        clearInterval(timerInt);
        localStorage.setItem('qwikTestResult', JSON.stringify({ title, questions, state }));
        window.location.href = 'result.html';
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
        timerDisplay.textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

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
        const sel = state[idx].selected;
        const subj = q.subject || 'सामान्य';
        if (!subjMap[subj]) subjMap[subj] = { total: 0, correct: 0, incorrect: 0, unattempted: 0 };
        subjMap[subj].total++;

        if (sel === null) {
            unattempted++;
            subjMap[subj].unattempted++;
        } else if (sel === q.correctIndex) {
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
        const letters = ['A', 'B', 'C', 'D'];

        questions.forEach((q, idx) => {
            const sel = state[idx].selected;
            let type = 'unattempted';
            if (sel !== null) type = (sel === q.correctIndex) ? 'correct' : 'incorrect';
            if (filter !== 'all' && filter !== type) return;

            const item = document.createElement('div');
            item.className = 'sol-item';

            const optsHtml = q.options.map((o, oIdx) => {
                let cls = 'sol-choice';
                if (oIdx === q.correctIndex) cls += ' correct-ans';
                else if (oIdx === sel) cls += ' wrong-ans';
                return `<div class="${cls}"><strong>${letters[oIdx]}.</strong> ${o}</div>`;
            }).join('');

            item.innerHTML = `
                <div style="font-weight:600;margin-bottom:8px;white-space:pre-line;">प्रश्न ${idx + 1} (${q.subject || 'सामान्य'}): ${q.question}</div>
                ${optsHtml}
                <div class="exp-note"><strong>व्याख्या:</strong> ${q.explanation || 'व्याख्या उपलब्ध नहीं है।'}</div>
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
