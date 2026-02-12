console.log("Student App loading...");

import { rtdb } from './firebase-config.js';
import { ref, set, onDisconnect, serverTimestamp, onValue } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

console.log("Imports successful.");

// --- Data Layer (localStorage) ---
const DataStore = {
    get(key, defaultVal = null) {
        const val = localStorage.getItem(`soroban_${key}`);
        return val ? JSON.parse(val) : defaultVal;
    },
    set(key, value) {
        localStorage.setItem(`soroban_${key}`, JSON.stringify(value));
    }
};

// --- State ---
const state = {
    user: null,
    tournament: null,
    currentTableIndex: 1,
    answers: {},
    examStartTime: null,
    timerInterval: null,
    examData: null,
    isTrainingMode: false,
    activeTableKeys: [] // List of tables that actually have data
};

// --- DOM Elements ---
const sections = {
    login: document.getElementById('login-section'),
    welcome: document.getElementById('welcome-section'),
    exam: document.getElementById('exam-section'),
    finished: document.getElementById('finished-section'),
    loading: document.getElementById('loading'),
    terms: document.getElementById('terms-section'),
    choice: document.getElementById('choice-section'),
};

const loginForm = document.getElementById('login-form');
const userInfo = document.getElementById('user-info');
const displayName = document.getElementById('display-name');
const logoutBtn = document.getElementById('logout-btn');
const startBtn = document.getElementById('start-exam-btn');
const statusMsg = document.getElementById('tournament-status-message');
const countdownContainer = document.getElementById('countdown-container');
const countdownTimer = document.getElementById('countdown-timer');
const termsModal = document.getElementById('terms-modal');
const agreeTermsBtn = document.getElementById('agree-terms-btn');
const backToMenuBtn = document.getElementById('back-to-menu-btn');


// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM Ready. Initializing Student App...");
    init();
});

function init() {
    // 1. Check if user is already logged in (using sessionStorage for better security/expiry)
    const savedUser = sessionStorage.getItem('soroban_current_user');
    if (savedUser) {
        state.user = JSON.parse(savedUser);
        showUserLoggedIn();
    }

    // 2. Initialize tournament data
    checkTournamentStatus();

    // 3. Periodic tournament status check
    setInterval(checkTournamentStatus, 30000);

    // 4. Setup button listeners
    backToMenuBtn.addEventListener('click', showChoiceSection);
}

// --- Terms Modal ---
function showTermsModal() {
    termsModal.classList.remove('hidden');
}

function hideTermsModal() {
    termsModal.classList.add('hidden');
}

agreeTermsBtn.addEventListener('click', () => {
    hideTermsModal();
    showChoiceSection();
});

// --- Mode Selection ---
function showChoiceSection() {
    sections.login.classList.add('hidden');
    sections.welcome.classList.add('hidden');
    sections.exam.classList.add('hidden');
    sections.finished.classList.add('hidden');
    sections.choice.classList.remove('hidden');

    userInfo.classList.remove('hidden');
    userInfo.style.display = 'flex';
    displayName.textContent = `مرحباً، ${state.user.username}! 👋`;
}

document.getElementById('choose-training-btn').addEventListener('click', () => {
    state.isTrainingMode = true;
    startExam();
});

document.getElementById('choose-championship-btn').addEventListener('click', () => {
    state.isTrainingMode = false;
    sections.choice.classList.add('hidden');
    sections.welcome.classList.remove('hidden');
    checkTournamentStatus();
});

function startExam() {
    // Load test data for student's level
    const tests = DataStore.get(`tests_level${state.user.level}`, {});

    // Filter tables that actually have operations
    state.activeTableKeys = Object.keys(tests)
        .filter(k => k.startsWith('table'))
        .filter(k => Array.isArray(tests[k]) && tests[k].length > 0)
        .sort((a, b) => {
            const numA = parseInt(a.replace('table', ''));
            const numB = parseInt(b.replace('table', ''));
            return numA - numB;
        });

    if (state.activeTableKeys.length === 0) {
        alert("لا توجد عمليات متاحة حالياً لنمط " + (state.isTrainingMode ? "التدريب" : "البطولة") + ". يرجى التواصل مع الإدارة.");
        return;
    }

    state.examData = tests;
    state.examStartTime = new Date();
    state.currentTableIndex = 0; // Index in activeTableKeys
    state.answers = {};

    if (!state.isTrainingMode) {
        // Update student status ONLY for championship
        updateStudentStatus({ status: 'active', startedAt: new Date().toISOString() });
    }

    // Switch UI
    sections.welcome.classList.add('hidden');
    sections.choice.classList.add('hidden');
    sections.exam.classList.remove('hidden');

    // Badge and UI adjustments for training
    const modeBadge = document.getElementById('exam-mode-badge');
    if (state.isTrainingMode) {
        modeBadge.classList.remove('hidden');
    } else {
        modeBadge.classList.add('hidden');
    }

    renderTable(0);
    startExamTimer();
}


// --- Auth ---
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();
    const errorMsg = document.getElementById('login-error');
    errorMsg.classList.add('hidden');

    const students = DataStore.get('students', []);
    const user = students.find(s => s.username === username && s.password === password);

    if (!user) {
        errorMsg.textContent = "بيانات الدخول غير صحيحة";
        errorMsg.classList.remove('hidden');
        return;
    }

    if (user.status === 'finished') {
        errorMsg.textContent = "لقد أنهيت الاختبار مسبقاً.";
        errorMsg.classList.remove('hidden');
        return;
    }

    if (user.status === 'inactive') {
        errorMsg.textContent = "حسابك غير نشط. تواصل مع الإدارة.";
        errorMsg.classList.remove('hidden');
        return;
    }

    state.user = user;
    sessionStorage.setItem('soroban_current_user', JSON.stringify(user));

    // Show terms modal instead of going directly to welcome screen
    showTermsModal();
});

function showUserLoggedIn() {
    sections.login.classList.add('hidden');
    sections.welcome.classList.remove('hidden');
    userInfo.classList.remove('hidden');
    userInfo.style.display = 'flex';
    displayName.textContent = `مرحباً، ${state.user.username}! 👋`;
    checkTournamentStatus();

    // --- Firebase Presence ---
    try {
        if (state.user) {
            const studentId = state.user.id || state.user.username || 'unknown';
            console.log("Setting up student presence tracking for ID:", studentId);
            const userStatusRef = ref(rtdb, 'status/' + studentId);
            const isOnline = {
                online: true,
                username: state.user.username,
                timestamp: serverTimestamp()
            };
            const isOffline = {
                online: false,
                username: state.user.username,
                timestamp: serverTimestamp()
            };

            const connectedRef = ref(rtdb, '.info/connected');
            onValue(connectedRef, (snapshot) => {
                console.log("Firebase Connection state changed:", snapshot.val());
                if (snapshot.val() === false) {
                    return; // Not connected
                }
                onDisconnect(userStatusRef).set(isOffline).then(() => {
                    console.log("Student marked as online in RTDB");
                    set(userStatusRef, isOnline).catch(err => {
                        console.error("Firebase Presence Set Error:", err);
                    });
                }).catch(err => {
                    console.error("Firebase onDisconnect Error:", err);
                });
            });
        } else {
            console.warn("No user found in state, skipping presence setup.");
        }
    } catch (error) {
        console.error("Firebase Presence Error (App will still work):", error);
    }
}

function showFinished() {
    sections.login.classList.add('hidden');
    sections.welcome.classList.add('hidden');
    sections.exam.classList.add('hidden');
    sections.choice.classList.add('hidden');
    sections.finished.classList.remove('hidden');
    userInfo.classList.remove('hidden');
    userInfo.style.display = 'flex';
    displayName.textContent = `${state.user.username}`;

    if (state.isTrainingMode) {
        document.getElementById('finish-icon').textContent = '🎯';
        document.getElementById('finish-title').textContent = 'انتهى التدريب!';
        document.getElementById('finish-message').textContent = 'أحسنت! يمكنك رؤية نتيجتك أدناه وإعادة المحاولة لتحسين مستواك.';
        document.getElementById('training-result-container').classList.remove('hidden');
        document.getElementById('back-to-choice-btn').classList.remove('hidden');
    } else {
        document.getElementById('finish-icon').textContent = '🎉';
        document.getElementById('finish-title').textContent = 'تم إرسال إجاباتك بنجاح!';
        document.getElementById('finish-message').textContent = 'شكراً لمشاركتك. سيتم إعلان النتائج من قبل الإدارة.';
        document.getElementById('training-result-container').classList.add('hidden');
        document.getElementById('back-to-choice-btn').classList.add('hidden');
    }
}

logoutBtn.addEventListener('click', () => {
    if (state.user) {
        const userStatusRef = ref(rtdb, 'status/' + state.user.id);
        set(userStatusRef, { online: false, timestamp: serverTimestamp() });
    }
    sessionStorage.removeItem('soroban_current_user');
    location.reload();
});

document.getElementById('finished-logout-btn').addEventListener('click', () => {
    if (state.user) {
        const userStatusRef = ref(rtdb, 'status/' + state.user.id);
        set(userStatusRef, { online: false, timestamp: serverTimestamp() });
    }
    sessionStorage.removeItem('soroban_current_user');
    location.reload();
});

// --- Tournament Status ---
function checkTournamentStatus() {
    state.tournament = DataStore.get('tournament', { active: false, startTime: '', duration: 10 });
    if (!state.user) return;
    updateWelcomeUI();
}

let countdownInterval;
function updateWelcomeUI() {
    const { active, startTime } = state.tournament;
    const now = new Date();
    const start = startTime ? new Date(startTime) : null;

    if (!active) {
        statusMsg.textContent = "⛔ البطولة مغلقة حالياً، يمكنك التدرب في انتظار البطولة القادمة.";
        statusMsg.className = "text-xl font-bold text-red-500 mb-6";
        countdownContainer.classList.add('hidden');
        startBtn.classList.add('hidden');
        backToMenuBtn.classList.remove('hidden'); // Show back button
        return;
    }

    // If active, ensure the back button is hidden
    backToMenuBtn.classList.add('hidden');

    if (start && !isNaN(start) && now < start) {
        statusMsg.textContent = "⏳ البطولة ستبدأ قريباً...";
        statusMsg.className = "text-xl font-bold text-yellow-600 mb-6";
        countdownContainer.classList.remove('hidden');
        startBtn.classList.add('hidden');
        startCountdown(start);
    } else {
        statusMsg.textContent = "✅ البطولة جارية الآن!";
        statusMsg.className = "text-xl font-bold text-green-600 mb-6";
        countdownContainer.classList.add('hidden');
        if (state.user.status !== 'finished') {
            startBtn.classList.remove('hidden');
        }
    }
}

function startCountdown(targetDate) {
    if (countdownInterval) clearInterval(countdownInterval);

    function update() {
        const now = new Date().getTime();
        const distance = targetDate.getTime() - now;

        if (distance < 1000) {
            clearInterval(countdownInterval);
            updateWelcomeUI();
            return;
        }

        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);

        countdownTimer.textContent =
            `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    update();
    countdownInterval = setInterval(update, 1000);
}

// --- Exam Logic ---
startBtn.addEventListener('click', () => {
    startExam();
});

function renderTable(activeIndex) {
    const container = document.getElementById('operations-container');
    container.innerHTML = '';

    const tableKey = state.activeTableKeys[activeIndex];
    const tableData = state.examData[tableKey];
    const realTableNum = tableKey.replace('table', '');

    document.getElementById('current-table-display').textContent = realTableNum;
    updateProgressBar(activeIndex + 1);

    if (tableData) {
        tableData.forEach((op, index) => {
            const opDiv = document.createElement('div');
            opDiv.className = "bg-white p-4 rounded-xl shadow border border-gray-100 flex flex-col items-center";

            const numsHtml = op.numbers.join('<br>');

            opDiv.innerHTML = `
                <div class="text-lg font-bold text-gray-400 mb-2">#${index + 1}</div>
                <div class="bg-gray-50 w-full p-3 rounded text-center text-xl font-mono leading-relaxed mb-3 font-semibold text-gray-800 select-none" dir="ltr">
                    ${numsHtml}
                </div>
                <input type="number" data-idx="${index}" class="op-input w-full border-2 border-gray-200 rounded-lg p-2 text-center text-lg focus:border-indigo-500 outline-none transition" dir="ltr" placeholder="؟">
            `;
            container.appendChild(opDiv);
        });
    }

    // Button logic
    const nextBtn = document.getElementById('next-table-btn');
    const submitBtn = document.getElementById('submit-exam-btn');

    if (activeIndex >= state.activeTableKeys.length - 1) {
        nextBtn.classList.add('hidden');
        submitBtn.classList.remove('hidden');
    } else {
        nextBtn.classList.remove('hidden');
        submitBtn.classList.add('hidden');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.getElementById('next-table-btn').addEventListener('click', () => {
    saveCurrentTableAnswers();
    state.currentTableIndex++;
    renderTable(state.currentTableIndex);
});

document.getElementById('submit-exam-btn').addEventListener('click', () => {
    if (confirm("هل أنت متأكد من إنهاء الاختبار؟")) {
        finishExam();
    }
});

function saveCurrentTableAnswers() {
    const tableKey = state.activeTableKeys[state.currentTableIndex];
    if (!tableKey) return;

    const inputs = document.querySelectorAll('.op-input');
    const tableAnswers = [];
    inputs.forEach(input => {
        tableAnswers.push(input.value ? parseInt(input.value) : null);
    });
    state.answers[tableKey] = tableAnswers;
}

function updateProgressBar(count) {
    const total = state.activeTableKeys.length;
    const width = (count / total) * 100;
    document.getElementById('progress-bar').style.width = `${width}%`;
}

function startExamTimer() {
    const durationMins = state.tournament.duration || 10;
    let timeLeft = durationMins * 60;
    const timerDisplay = document.getElementById('exam-timer');

    state.timerInterval = setInterval(() => {
        timeLeft--;
        const m = Math.floor(timeLeft / 60);
        const s = timeLeft % 60;
        timerDisplay.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

        if (timeLeft <= 60) {
            timerDisplay.classList.add('text-red-400');
        }

        if (timeLeft <= 0) {
            clearInterval(state.timerInterval);
            alert("⏰ انتهى الوقت!");
            finishExam();
        }
    }, 1000);
}

function finishExam() {
    clearInterval(state.timerInterval);
    saveCurrentTableAnswers();

    // Calculate Score
    let totalScore = 0;
    state.activeTableKeys.forEach(tableKey => {
        const correctOps = state.examData[tableKey] || [];
        const userAnswers = state.answers[tableKey] || [];

        correctOps.forEach((op, idx) => {
            if (userAnswers[idx] !== undefined && userAnswers[idx] !== null && userAnswers[idx] === op.answer) {
                totalScore += 1;
            }
        });
    });

    const endTime = new Date();
    const durationSeconds = (endTime - state.examStartTime) / 1000;

    if (state.isTrainingMode) {
        // Show training results
        document.getElementById('training-score').textContent = totalScore;
        const totalOps = state.activeTableKeys.reduce((acc, k) => acc + (state.examData[k] ? state.examData[k].length : 0), 0);
        document.getElementById('training-total').textContent = totalOps;
    } else {
        // Update student ONLY for championship
        updateStudentStatus({
            status: 'finished',
            score: totalScore,
            duration: durationSeconds,
            finishedAt: new Date().toISOString()
        });

        // Save answers ONLY for championship
        const allAnswers = DataStore.get('student_answers', {});
        allAnswers[state.user.id] = state.answers;
        DataStore.set('student_answers', allAnswers);
    }

    // Show finish screen
    showFinished();
}

// --- Training Actions ---
document.getElementById('retry-training-btn').addEventListener('click', () => {
    startExam();
});

document.getElementById('back-to-choice-btn').addEventListener('click', () => {
    showChoiceSection();
});

function updateStudentStatus(updates) {
    const students = DataStore.get('students', []);
    const idx = students.findIndex(s => s.id === state.user.id);
    if (idx !== -1) {
        Object.assign(students[idx], updates);
        DataStore.set('students', students);
        state.user = students[idx];
        sessionStorage.setItem('soroban_current_user', JSON.stringify(state.user));
    }
}

// --- Inactivity Tracking ---
window.addEventListener('beforeunload', () => {
    // If student has started the exam but hasn't finished (status is still 'active')
    if (state.user && state.examStartTime && state.user.status !== 'finished') {
        updateStudentStatus({ status: 'inactive' });
    }
});

// Helper
function showLoading(show) {
    sections.loading.classList.toggle('hidden', !show);
}