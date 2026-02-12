/*
 * Soroban Championship - Admin Dashboard
 * Uses localStorage for data persistence
 */

console.log("Admin module loading...");

import { rtdb } from './firebase-config.js';
import { ref, onValue } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

console.log("Imports successful.");

// --- Data Layer (localStorage) ---
const DataStore = {
    get(key, defaultVal = null) {
        const val = localStorage.getItem(`soroban_${key}`);
        return val ? JSON.parse(val) : defaultVal;
    },
    set(key, value) {
        localStorage.setItem(`soroban_${key}`, JSON.stringify(value));
    },
    remove(key) {
        localStorage.removeItem(`soroban_${key}`);
    }
};

// --- State ---
const state = {
    isAdmin: false,
    tournamentConfig: DataStore.get('tournament', { active: false, startTime: '', duration: 10 }),
    students: DataStore.get('students', []),
    tests: DataStore.get('tests', {}),
    results: [],
    onlineStudentsCount: 0
};

// --- DOM Elements ---
const loginOverlay = document.getElementById('admin-login-overlay');
const adminWrapper = document.getElementById('admin-wrapper');
const loginForm = document.getElementById('admin-login-form');
const tournamentForm = document.getElementById('tournament-config-form');
const toggleBtn = document.getElementById('toggle-tournament-btn');
const statusText = document.getElementById('status-text');
const statusIndicator = document.getElementById('status-indicator');

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM Ready. Initializing Admin Dashboard...");
    init();
});

function init() {
    if (sessionStorage.getItem('soroban_admin_auth') === 'true') {
        showDashboard();
    }
    setupTabNavigation();
    setupLogin();
    setupTournamentControl();
    setupOperationsEditor();
    setupStudentManagement();
    setupResults();
    setupPresenceTracking();
    migrateStudentIds();
}

function migrateStudentIds() {
    const students = DataStore.get('students', []);
    let updated = false;
    students.forEach(s => {
        if (!s.id) {
            s.id = Date.now().toString() + Math.random().toString(36).substr(2, 5);
            updated = true;
        }
    });

    if (updated) {
        DataStore.set('students', students);
        state.students = students;
        console.log("✅ Student IDs migrated for presence tracking.");
    }
}

// --- Presence Tracking ---
function setupPresenceTracking() {
    try {
        console.log("Setting up Presence Tracking... RTDB initialized:", !!rtdb);
        const statusRef = ref(rtdb, 'status');
        const countDisplay = document.getElementById('online-users-count');

        onValue(statusRef, (snapshot) => {
            const data = snapshot.val();
            console.log("Presence Data received:", data);
            if (!data) {
                state.onlineStudentsCount = 0;
            } else {
                // Count users with online: true
                const onlineCount = Object.values(data).filter(s => {
                    return s.online === true;
                }).length;
                state.onlineStudentsCount = onlineCount;
            }
            console.log("Final Online Count:", state.onlineStudentsCount);

            if (countDisplay) {
                countDisplay.textContent = state.onlineStudentsCount;
            }
        }, (error) => {
            console.error("Firebase Presence Read Error (Check Database Rules):", error);
            if (error.message.includes("permission_denied")) {
                console.warn("TIP: Go to Firebase Console -> Realtime Database -> Rules and set them to public for testing, or add Auth.");
            }
        });
    } catch (error) {
        console.error("Firebase Presence Error (Dashboard will still work):", error);
    }
}

// --- Login Logic ---
function setupLogin() {
    if (!loginForm) {
        console.error("Login form not found in DOM!");
        return;
    }
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const pwdInput = document.getElementById('admin-password');
        const pwd = pwdInput ? pwdInput.value.trim() : "";
        console.log("Login attempt with password length:", pwd.length);

        if (pwd === "salim") {
            console.log("Login success.");
            sessionStorage.setItem('soroban_admin_auth', 'true');
            showDashboard();
        } else {
            console.warn("Login faillure: Incorrect password.");
            document.getElementById('admin-login-error').classList.remove('hidden');
        }
    });
}

function showDashboard() {
    state.isAdmin = true;
    loginOverlay.classList.add('hidden');
    adminWrapper.classList.remove('hidden');
    updateTournamentUI();
}

// --- Logout Logic ---
window.logoutAdmin = function () {
    console.log("Logging out admin...");
    sessionStorage.removeItem('soroban_admin_auth');
    location.reload();
};

// --- Tab Navigation ---
function setupTabNavigation() {
    const navBtns = document.querySelectorAll('.nav-btn');
    const tabs = document.querySelectorAll('.tab-content');

    navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            navBtns.forEach(b => b.classList.remove('active-nav'));
            btn.classList.add('active-nav');
            tabs.forEach(t => t.classList.add('hidden'));
            document.getElementById(`tab-${btn.dataset.tab}`).classList.remove('hidden');
            if (btn.dataset.tab === 'students') loadStudents();
            if (btn.dataset.tab === 'results') loadResults();
        });
    });
}

// --- Tournament Control ---
function setupTournamentControl() {
    updateTournamentUI();

    tournamentForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const start = document.getElementById('start-time').value;
        const duration = parseInt(document.getElementById('duration').value);
        state.tournamentConfig.startTime = start;
        state.tournamentConfig.duration = duration;
        DataStore.set('tournament', state.tournamentConfig);
        updateTournamentUI();
        alert("تم حفظ الإعدادات!");
    });

    toggleBtn.addEventListener('click', () => {
        if (!state.tournamentConfig.active && !state.tournamentConfig.startTime) {
            alert("يرجى تحديد وقت البدء قبل تنشيط البطولة.");
            return;
        }
        state.tournamentConfig.active = !state.tournamentConfig.active;
        DataStore.set('tournament', state.tournamentConfig);
        updateTournamentUI();
    });
}

function updateTournamentUI() {
    const { active, startTime, duration } = state.tournamentConfig;
    if (active) {
        statusText.textContent = "البطولة نشطة ✅";
        statusText.className = "text-lg font-medium text-green-600";
        statusIndicator.className = "w-4 h-4 rounded-full bg-green-500 animate-pulse";
        toggleBtn.textContent = "إيقاف البطولة 🛑";
        toggleBtn.className = "w-full py-3 rounded-lg font-bold text-white transition bg-red-600 hover:bg-red-700";
    } else {
        statusText.textContent = "موقوفة حالياً";
        statusText.className = "text-lg font-medium text-red-500";
        statusIndicator.className = "w-4 h-4 rounded-full bg-red-500";
        toggleBtn.textContent = "تنشيط البطولة ✅";
        toggleBtn.className = "w-full py-3 rounded-lg font-bold text-white transition bg-green-600 hover:bg-green-700";
    }
    document.getElementById('start-time').value = startTime || '';
    document.getElementById('duration').value = duration || 10;
}

// --- Operations Editor ---
function setupOperationsEditor() {
    const tablesNav = document.getElementById('tables-nav');
    const container = document.getElementById('operations-inputs-container');
    const levelSelector = document.getElementById('level-selector');
    let currentTable = 1;
    let currentLevel = levelSelector ? parseInt(levelSelector.value) : 1;
    let workingLevelTests = getTestsForLevel(currentLevel); // In-memory cache

    // Get tests for current level
    function getTestsForLevel(level) {
        return DataStore.get(`tests_level${level}`, {});
    }

    // Save tests for current level
    function saveTestsForLevel(level, data) {
        DataStore.set(`tests_level${level}`, data);
    }

    // Level change handler
    levelSelector.addEventListener('change', () => {
        syncCurrentTableToCache(); // Sync current inputs before level changes
        currentLevel = parseInt(levelSelector.value);
        workingLevelTests = getTestsForLevel(currentLevel); // Reload cache for new level
        currentTable = 1;
        document.getElementById('current-edit-table').textContent = 1;
        // Reset table nav active state
        Array.from(tablesNav.children).forEach((b, idx) => {
            b.className = idx === 0
                ? 'px-4 py-2 rounded-full text-sm font-bold border transition bg-slate-800 text-white'
                : 'px-4 py-2 rounded-full text-sm font-bold border transition bg-white text-gray-700 hover:bg-gray-100';
        });
        renderEditorInputs();
    });

    // Generate Table Navigation Buttons
    tablesNav.innerHTML = ''; // Clear existing
    tablesNav.classList.add('flex-wrap'); // Ensure wrapping for buttons
    for (let i = 1; i <= 15; i++) {
        const btn = document.createElement('button');
        btn.textContent = `جدول ${i}`;
        btn.className = i === 1
            ? 'px-4 py-2 rounded-full text-sm font-bold border transition bg-slate-800 text-white'
            : 'px-4 py-2 rounded-full text-sm font-bold border transition bg-white text-gray-700 hover:bg-gray-100';
        btn.onclick = () => {
            syncCurrentTableToCache(); // Buffer current inputs
            currentTable = i;
            document.getElementById('current-edit-table').textContent = i;
            Array.from(tablesNav.children).forEach(b => {
                b.className = 'px-4 py-2 rounded-full text-sm font-bold border transition bg-white text-gray-700 hover:bg-gray-100';
            });
            btn.className = 'px-4 py-2 rounded-full text-sm font-bold border transition bg-slate-800 text-white';
            renderEditorInputs();
        };
        tablesNav.appendChild(btn);
    }

    function renderEditorInputs() {
        container.innerHTML = '';
        const savedOps = workingLevelTests[`table${currentTable}`] || [];

        for (let i = 0; i < 10; i++) {
            const existing = savedOps[i] || { numbers: [], answer: '' };
            const div = document.createElement('div');
            div.className = "bg-white p-3 rounded shadow-sm border";
            div.innerHTML = `
                <label class="block text-xs font-bold text-gray-500 mb-1">عملية #${i + 1}</label>
                <textarea id="op-nums-${i}" class="w-full border p-1 text-sm font-mono h-24 mb-2" placeholder="أدخل الأرقام (سطر لكل رقم)&#10;4&#10;3&#10;5&#10;8">${existing.numbers.join('\n')}</textarea>
                <input type="number" id="op-ans-${i}" class="w-full border p-1 text-sm font-bold placeholder-gray-400" placeholder="النتيجة الصحيحة" value="${existing.answer}">
            `;
            container.appendChild(div);
        }
    }

    function syncCurrentTableToCache() {
        const operations = [];
        for (let i = 0; i < 10; i++) {
            const numsEl = document.getElementById(`op-nums-${i}`);
            const ansEl = document.getElementById(`op-ans-${i}`);
            if (!numsEl || !ansEl) continue;

            const numsVal = numsEl.value;
            const ansVal = ansEl.value;
            if (numsVal || ansVal) {
                operations.push({
                    numbers: numsVal.split('\n').filter(n => n.trim() !== ''),
                    answer: ansVal !== '' ? parseInt(ansVal) : ''
                });
            }
        }
        workingLevelTests[`table${currentTable}`] = operations;
    }

    renderEditorInputs();

    // Save Button (Current Table Only)
    document.getElementById('save-operations-btn').addEventListener('click', () => {
        syncCurrentTableToCache();
        saveTestsForLevel(currentLevel, workingLevelTests);
        alert(`✅ تم حفظ عمليات الجدول ${currentTable} للمستوى ${currentLevel} بنجاح!`);
    });

    // Save All Tables
    const saveAllBtn = document.getElementById('save-all-operations-btn');
    if (saveAllBtn) {
        saveAllBtn.addEventListener('click', () => {
            syncCurrentTableToCache();
            saveTestsForLevel(currentLevel, workingLevelTests);

            let totalOps = 0;
            for (let i = 1; i <= 15; i++) {
                totalOps += (workingLevelTests[`table${i}`] || []).length;
            }

            alert(`✅ تم حفظ جميع الجداول للمستوى ${currentLevel} بنجاح!\nإجمالي العمليات المحفوظة: ${totalOps}`);
        });
    }

    // --- Operation Generator ---
    function setupOperationGenerator() {
        const genBtn = document.getElementById('generate-ops-btn');
        if (!genBtn) return;

        let currentGenMode = 'mixed'; // Default to MIXED (Direct)

        // Mode Toggles
        const mixedBtn = document.getElementById('gen-mode-mixed');
        const littleBtn = document.getElementById('gen-mode-little');
        const normalBtn = document.getElementById('gen-mode-normal');

        const updateGenModeUI = (mode) => {
            currentGenMode = mode;
            [mixedBtn, littleBtn, normalBtn].forEach(btn => {
                if (!btn) return;
                const isSelected = btn.id === `gen-mode-${mode}`;
                if (isSelected) {
                    btn.className = 'flex-1 min-w-[100px] py-2 px-3 rounded-lg font-bold transition-all bg-indigo-600 text-white shadow-lg border border-indigo-400 text-sm';
                } else {
                    btn.className = 'flex-1 min-w-[100px] py-2 px-3 rounded-lg font-bold transition-all text-indigo-300 hover:text-white text-sm';
                }
            });
        };

        if (mixedBtn) mixedBtn.onclick = () => updateGenModeUI('mixed');
        if (littleBtn) littleBtn.onclick = () => updateGenModeUI('little');
        if (normalBtn) normalBtn.onclick = () => updateGenModeUI('normal');

        function isLittleFriendCalculation(v, signedN) {
            // Check if calculation follows "Direct" or "Little Friend" rules per rod
            const n = Math.abs(signedN);
            const sV = String(Math.abs(v)).padStart(10, '0');
            const sN = String(n).padStart(10, '0');

            for (let i = 0; i < 10; i++) {
                const dv = parseInt(sV[i]);
                const dn = parseInt(sN[i]);

                if (signedN >= 0) { // Addition
                    // Rule 1: Direct
                    if ((dv % 5) + dn <= 4 && (dv + dn <= 9)) {
                        continue;
                    }
                    // Rule 2: Little Friend (Add 5, Sub 5-n)
                    if (dv < 5 && (dv % 5) + dn > 4 && (dv + dn <= 9)) {
                        continue;
                    }
                    return false; // Requires Big Friend or Carry
                } else { // Subtraction
                    // Rule 1: Direct
                    if ((dv % 5) >= dn) {
                        continue;
                    }
                    // Rule 2: Little Friend (Sub 5, Add 5-n)
                    if (dv >= 5 && (dv % 5) < dn && (dv - dn >= 0)) {
                        continue;
                    }
                    return false; // Requires Big Friend or Borrow
                }
            }
            return true;
        }

        function isDirectCalculation(v, signedN) {
            // Check if adding/subtracting n to/from v is "Direct" on all rods
            const n = Math.abs(signedN);
            const sV = String(Math.abs(v)).padStart(10, '0');
            const sN = String(n).padStart(10, '0');

            for (let i = 0; i < 10; i++) {
                const dv = parseInt(sV[i]);
                const dn = parseInt(sN[i]);

                if (signedN >= 0) { // Addition
                    if ((dv % 5) + (dn % 5) > 4) return false;
                    if (Math.floor(dv / 5) + Math.floor(dn / 5) > 1) return false;
                } else { // Subtraction
                    if ((dv % 5) - (dn % 5) < 0) return false;
                    if (Math.floor(dv / 5) - Math.floor(dn / 5) < 0) return false;
                }
            }
            return true;
        }

        genBtn.addEventListener('click', () => {
            console.log(`Operation Generator Clicked - Level: ${currentLevel}, Table: ${currentTable}`);
            const selectedDigits = Array.from(document.querySelectorAll('.gen-digit:checked')).map(cb => parseInt(cb.value));
            const rowsCount = parseInt(document.getElementById('gen-rows').value) || 5;
            const totalToGen = parseInt(document.getElementById('gen-count').value) || 10;

            if (selectedDigits.length === 0) {
                alert("⚠️ يرجى اختيار فئة أرقام واحدة على الأقل (أحاد، عشرات...)");
                return;
            }

            // 1. Get existing operations from all 15 tables
            syncCurrentTableToCache(); // Sync manual edits first
            const existingOperations = [];
            for (let t = 1; t <= 15; t++) {
                const tableOps = workingLevelTests[`table${t}`] || [];
                existingOperations.push(...tableOps);
            }

            if (existingOperations.length + totalToGen > 150) {
                const available = 150 - existingOperations.length;
                if (available <= 0) {
                    alert("❌ الجداول ممتلئة بالكامل (150 عملية). يرجى مسح الجداول أو حذف بعض العمليات أولاً.");
                    return;
                }
                if (!confirm(`سيتم توليد ${available} عملية فقط لأن الحد الأقصى للجداول هو 150 عملية. هل تود الاستمرار؟`)) return;
                // Adjust count
                totalToGen = available;
            }

            if (!confirm(`سيتم توليد ${totalToGen} عملية وإضافتها بعد العمليات الـ ${existingOperations.length} الموجودة حالياً. هل أنت متأكد؟`)) return;

            // 2. Generate new operations
            const newOps = [];
            for (let i = 0; i < totalToGen; i++) {
                const numbers = [];
                let currentSum = 0;
                for (let r = 0; r < rowsCount; r++) {
                    let num = 0;
                    let signedNum = 0;
                    let isValid = false;
                    let attempts = 0;

                    while (!isValid && attempts < 100) {
                        const category = selectedDigits[Math.floor(Math.random() * selectedDigits.length)];
                        num = generateRandomByCat(category);
                        attempts++;

                        if (r === 0) {
                            signedNum = num;
                            if (currentGenMode === 'mixed') {
                                if (isDirectCalculation(0, signedNum)) isValid = true;
                            } else if (currentGenMode === 'little') {
                                if (isLittleFriendCalculation(0, signedNum)) isValid = true;
                            } else {
                                isValid = true;
                            }
                        } else {
                            const isSubtraction = Math.random() < 0.5;
                            signedNum = isSubtraction ? -num : num;

                            if (currentGenMode === 'mixed') {
                                if (currentSum + signedNum >= 0 && isDirectCalculation(currentSum, signedNum)) {
                                    isValid = true;
                                }
                            } else if (currentGenMode === 'little') {
                                if (currentSum + signedNum >= 0 && isLittleFriendCalculation(currentSum, signedNum)) {
                                    isValid = true;
                                }
                            } else {
                                if (currentSum + signedNum >= 0) isValid = true;
                            }
                        }
                    }

                    if (r === 0) {
                        numbers.push(String(signedNum));
                        currentSum = signedNum;
                    } else {
                        numbers.push(signedNum > 0 ? String(signedNum) : `${signedNum}`);
                        currentSum += signedNum;
                    }
                }
                newOps.push({ numbers, answer: currentSum });
            }

            // 3. Combine and Distribute
            const combinedOps = [...existingOperations, ...newOps];
            const opsPerTable = 10;

            for (let t = 1; t <= 15; t++) {
                const startIdx = (t - 1) * opsPerTable;
                const endIdx = startIdx + opsPerTable;
                const tableOps = combinedOps.slice(startIdx, endIdx);
                workingLevelTests[`table${t}`] = tableOps;
            }

            saveTestsForLevel(currentLevel, workingLevelTests);
            renderEditorInputs();

            alert(`✅ تم توليد وإضافة ${newOps.length} عملية بنجاح! الإجمالي الآن: ${combinedOps.length}/150`);
        });

        // Clear All Tables
        const clearBtn = document.getElementById('clear-all-ops-btn');
        if (clearBtn) {
            clearBtn.onclick = () => {
                if (!confirm(`⚠️ هل أنت متأكد من مسح جميع الـ 15 جدول في المستوى ${currentLevel}؟ لا يمكن التراجع عن هذه الخطوة.`)) return;
                workingLevelTests = {}; // Clear cache
                saveTestsForLevel(currentLevel, workingLevelTests);
                renderEditorInputs();
                alert("✅ تم مسح جميع الجداول.");
            };
        }

        // Multiplication Generator
        const multBtn = document.getElementById('generate-mult-btn');
        if (multBtn) {
            multBtn.addEventListener('click', () => {
                const d1 = parseInt(document.getElementById('gen-digits-1').value) || 2;
                const d2 = parseInt(document.getElementById('gen-digits-2').value) || 1;
                const count = parseInt(document.getElementById('gen-count').value) || 10;

                generateAndDistributeType('✖️', (o1, o2) => o1 * o2, d1, d2, count);
            });
        }

        // Division Generator
        const divBtn = document.getElementById('generate-div-btn');
        if (divBtn) {
            divBtn.addEventListener('click', () => {
                const d1 = parseInt(document.getElementById('gen-digits-1').value) || 3;
                const d2 = parseInt(document.getElementById('gen-digits-2').value) || 1;
                const count = parseInt(document.getElementById('gen-count').value) || 10;

                // For division, we generate the answer and the divisor, then calc the dividend
                // to ensure clean division.
                // d1 is the dividend digits, d2 is divisor digits.
                // approximate answer digits = d1 - d2 + 1 (roughly)
                const ansDigits = Math.max(1, d1 - d2);

                generateAndDistributeType('➗', (divident, divisor) => divident / divisor, d1, d2, count, true);
            });
        }

        function generateAndDistributeType(symbol, calcFn, d1, d2, count, isDivision = false) {
            // 1. Get existing operations from all 15 tables
            syncCurrentTableToCache(); // Sync manual edits first
            const existingOperations = [];
            for (let t = 1; t <= 15; t++) {
                existingOperations.push(...(workingLevelTests[`table${t}`] || []));
            }

            if (existingOperations.length >= 150) {
                alert("❌ الجداول ممتلئة بالكامل (150 عملية كحد أقصى).");
                return;
            }
            const actualToGen = Math.min(count, 150 - existingOperations.length);

            const newOps = [];
            for (let i = 0; i < actualToGen; i++) {
                let num1, num2, answer;
                if (isDivision) {
                    // divisor (num2) has d2 digits
                    num2 = generateNumberWithDigits(d2);
                    // result has d1-d2+1 digits? Let's keep it simple:
                    // dividend (num1) HAS d1 digits.
                    // Let's generate result from (d1-d2) digits
                    const resDigits = Math.max(1, d1 - d2);
                    const result = generateNumberWithDigits(resDigits);
                    num1 = num2 * result;
                    answer = result;
                    // If num1 doesn't have exactly d1 digits, we might need to retry or ignore
                } else {
                    num1 = generateNumberWithDigits(d1);
                    num2 = generateNumberWithDigits(d2);
                    answer = num1 * num2;
                }
                newOps.push({
                    numbers: [String(num1), `${symbol} ${num2}`],
                    answer: answer
                });
            }

            const combinedOps = [...existingOperations, ...newOps];
            for (let t = 1; t <= 15; t++) {
                workingLevelTests[`table${t}`] = combinedOps.slice((t - 1) * 10, t * 10);
            }
            saveTestsForLevel(currentLevel, workingLevelTests);
            renderEditorInputs();
            alert(`✅ تم توليد ${newOps.length} عملية ${isDivision ? 'قسمة' : 'ضرب'} بنجاح!`);
        }

        function generateNumberWithDigits(digits) {
            const min = Math.pow(10, digits - 1);
            const max = Math.pow(10, digits) - 1;
            return Math.floor(Math.random() * (max - min + 1)) + min;
        }

        function generateRandomByCat(cat) {
            // cat is 1, 10, 100, 1000...
            const min = cat === 1 ? 1 : cat;
            const max = (cat * 10) - 1;
            return Math.floor(Math.random() * (max - min + 1)) + min;
        }
    }


    setupOperationGenerator();
}

// --- Student Management ---
function setupStudentManagement() {
    const form = document.getElementById('add-student-form');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const username = document.getElementById('new-username').value.trim();
        const password = document.getElementById('new-password').value.trim();
        const level = parseInt(document.getElementById('new-level').value);

        if (!username || !password) {
            alert("يرجى ملء جميع الحقول");
            return;
        }

        // Check duplicate
        if (state.students.find(s => s.username === username)) {
            alert("اسم المستخدم موجود مسبقاً!");
            return;
        }

        const newStudent = {
            id: Date.now().toString(),
            username,
            password,
            level,
            status: 'active',
            score: 0,
            duration: null,
            startedAt: null,
            finishedAt: null,
            createdAt: new Date().toISOString()
        };

        state.students.push(newStudent);
        DataStore.set('students', state.students);
        form.reset();
        document.getElementById('new-level').value = 1;
        loadStudents();
        alert("تمت إضافة الطالب بنجاح ✅");
    });

    // --- Auto Activation Logic ---
    const autoActivationToggle = document.getElementById('auto-activation-toggle');

    // Persist toggle state from localStorage
    const savedToggleState = DataStore.get('auto_activation_toggle', false);
    if (savedToggleState) {
        autoActivationToggle.checked = true;
    }

    autoActivationToggle.addEventListener('change', () => {
        DataStore.set('auto_activation_toggle', autoActivationToggle.checked);
    });

    // --- Excel Export Logic ---
    const exportExcelBtn = document.getElementById('export-excel-btn');
    if (exportExcelBtn) {
        exportExcelBtn.addEventListener('click', () => {
            console.log("Export to Excel button clicked.");
            const students = DataStore.get('students', []);

            if (students.length === 0) {
                alert("لا يوجد طلاب لتصديرهم.");
                return;
            }

            // 1. Prepare data for the worksheet
            const dataToExport = students.map(student => ({
                'اسم المستخدم': student.username,
                'كلمة السر': student.password,
                'المستوى': student.level
            }));

            // 2. Create a new worksheet
            const worksheet = XLSX.utils.json_to_sheet(dataToExport);

            // 3. Create a new workbook
            const workbook = XLSX.utils.book_new();

            // 4. Append the worksheet to the workbook
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');

            // 5. Trigger the download of the file
            XLSX.writeFile(workbook, 'students.xlsx');
            console.log("Successfully triggered Excel file download.");
        });
    }

    // --- Excel Import Logic ---
    const importExcelBtn = document.getElementById('import-excel-btn');
    const excelFileInput = document.getElementById('excel-file-input');

    if (importExcelBtn && excelFileInput) {
        importExcelBtn.addEventListener('click', () => {
            excelFileInput.click(); // Trigger the hidden file input
        });

        excelFileInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (!file) {
                return;
            }

            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    const importedStudents = XLSX.utils.sheet_to_json(worksheet);

                    const currentStudents = DataStore.get('students', []);
                    let addedCount = 0;
                    let skippedCount = 0;

                    importedStudents.forEach(row => {
                        const username = row['اسم المستخدم'];
                        const password = row['كلمة السر'];
                        const level = row['المستوى'];

                        if (!username || !password) {
                            console.warn('Skipping row with missing username or password:', row);
                            skippedCount++;
                            return;
                        }

                        const usernameStr = String(username).trim();
                        const passwordStr = String(password).trim();

                        if (currentStudents.find(s => s.username === usernameStr)) {
                            console.warn(`Skipping duplicate student: ${usernameStr}`);
                            skippedCount++;
                            return;
                        }

                        const newStudent = {
                            id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
                            username: usernameStr,
                            password: passwordStr,
                            level: parseInt(level) || 1,
                            status: 'active',
                            score: 0,
                            duration: null,
                            startedAt: null,
                            finishedAt: null,
                            createdAt: new Date().toISOString()
                        };

                        currentStudents.push(newStudent);
                        addedCount++;
                    });

                    DataStore.set('students', currentStudents);
                    state.students = currentStudents;
                    loadStudents();

                    alert(`اكتمل الاستيراد.\n\n✅ تمت إضافة: ${addedCount} طالب\n⚠️ تم تخطي: ${skippedCount} (مكرر أو بيانات ناقصة)`);

                } catch (error) {
                    console.error("Error processing Excel file:", error);
                    alert("حدث خطأ أثناء معالجة ملف Excel. يرجى التأكد من أن الملف بالتنسيق الصحيح.");
                } finally {
                    // Reset file input to allow re-uploading the same file
                    excelFileInput.value = '';
                }
            };
            reader.readAsArrayBuffer(file);
        });
    }

    setInterval(() => {
        if (!autoActivationToggle.checked) return;

        let studentsModified = false;
        // Always get the latest data from storage to avoid race conditions
        const currentStudents = DataStore.get('students', []);

        currentStudents.forEach(student => {
            if (student.status === 'finished' || student.status === 'inactive') {
                student.status = 'active';
                // Also reset competition data, mirroring the manual reset
                student.startedAt = null;
                student.finishedAt = null;
                student.score = 0;
                student.duration = null;
                studentsModified = true;
            }
        });

        if (studentsModified) {
            console.log("Auto-resetting student statuses...");
            DataStore.set('students', currentStudents);
            state.students = currentStudents; // Update in-memory state

            // Refresh student list if the tab is currently visible
            const studentsTab = document.getElementById('tab-students');
            if (studentsTab && !studentsTab.classList.contains('hidden')) {
                loadStudents();
            }
            // Refresh results list if that tab is visible, as results will change
            const resultsTab = document.getElementById('tab-results');
            if (resultsTab && !resultsTab.classList.contains('hidden')) {
                loadResults();
            }
        }
    }, 2000); // Check every 2 seconds
}

function loadStudents() {
    const tbody = document.getElementById('students-table-body');
    state.students = DataStore.get('students', []);

    if (state.students.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center p-8 text-gray-400">لا يوجد طلاب مسجلين</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    state.students.forEach(u => {
        const tr = document.createElement('tr');
        tr.className = "border-b hover:bg-gray-50 bg-white";

        let statusLabel = 'نشط';
        let statusClass = 'text-green-600';
        if (u.status === 'finished') {
            statusLabel = 'منتهي';
            statusClass = 'text-blue-600 font-bold';
        } else if (u.status === 'inactive') {
            statusLabel = 'غير نشط';
            statusClass = 'text-gray-400';
        }

        tr.innerHTML = `
            <td class="p-3 font-bold">${u.username}</td>
            <td class="p-3 font-mono text-xs text-gray-500">${u.password}</td>
            <td class="p-3 text-center">${u.level}</td>
            <td class="p-3 ${statusClass}">${statusLabel}</td>
            <td class="p-3 text-center space-x-2 space-x-reverse">
                <button onclick="resetStudent('${u.id}')" class="text-blue-500 hover:text-blue-700 text-xs underline">إعادة تعيين</button>
                <button onclick="deleteStudent('${u.id}')" class="text-red-500 hover:text-red-700 text-xs underline">حذف</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Global scope for inline onclick
window.resetStudent = (id) => {
    if (!confirm("هل أنت متأكد من إعادة تعيين حالة الطالب؟")) return;
    const student = state.students.find(s => s.id === id);
    if (student) {
        student.status = 'active';
        student.startedAt = null;
        student.finishedAt = null;
        student.score = 0;
        student.duration = null;
        DataStore.set('students', state.students);
        loadStudents();
    }
};

window.deleteStudent = (id) => {
    if (!confirm("حذف الطالب نهائياً؟")) return;
    state.students = state.students.filter(s => s.id !== id);
    DataStore.set('students', state.students);
    loadStudents();
};

// --- Results & Export ---
function setupResults() {
    document.getElementById('refresh-results-btn').addEventListener('click', loadResults);

    document.getElementById('export-pdf-btn').addEventListener('click', () => {
        const { jsPDF } = window.jspdf;
        const pdfDoc = new jsPDF();

        pdfDoc.setFontSize(18);
        pdfDoc.text("Soroban Tournament Results", 14, 20);
        pdfDoc.setFontSize(10);
        pdfDoc.text(`Generated: ${new Date().toLocaleString()}`, 14, 28);

        const tableColumn = ["Rank", "Name", "Score (/100)", "Time (s)"];
        const tableRows = [];

        state.results.forEach((r, index) => {
            tableRows.push([index + 1, r.username, r.score, r.duration ? r.duration.toFixed(1) : '-']);
        });

        pdfDoc.autoTable({
            head: [tableColumn],
            body: tableRows,
            startY: 35,
            theme: 'grid',
            headStyles: { fillColor: [30, 41, 59] },
        });

        pdfDoc.save("soroban_results.pdf");
    });

    document.getElementById('clear-data-btn').addEventListener('click', () => {
        if (!confirm("⚠️ تحذير: هذا سيقوم بمسح جميع نتائج الطلاب والإجابات! هل أنت متأكد؟")) return;

        state.students.forEach(s => {
            s.score = 0;
            s.duration = null;
            s.status = 'active';
            s.startedAt = null;
            s.finishedAt = null;
        });
        DataStore.set('students', state.students);
        DataStore.remove('student_answers');
        alert("تم تصفية النتائج بنجاح ✅");
        loadResults();
    });
}


function loadResults() {
    const tbody = document.getElementById('results-table-body');
    state.students = DataStore.get('students', []);

    // Filter finished students and sort
    state.results = state.students
        .filter(s => s.status === 'finished')
        .sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return (a.duration || 9999) - (b.duration || 9999);
        });

    if (state.results.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center p-8 text-gray-400">لا توجد نتائج حتى الآن</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    state.results.forEach((r, idx) => {
        const tr = document.createElement('tr');
        tr.className = "border-b hover:bg-gray-50";

        let medal = '';
        if (idx === 0) medal = '🥇 ';
        else if (idx === 1) medal = '🥈 ';
        else if (idx === 2) medal = '🥉 ';

        tr.innerHTML = `
            <td class="p-4 text-center font-bold text-gray-400">${medal}${idx + 1}</td>
            <td class="p-4 font-bold text-gray-800">${r.username}</td>
            <td class="p-4 text-green-600 font-bold text-xl">${r.score}</td>
            <td class="p-4 text-gray-600 font-mono">${r.duration ? r.duration.toFixed(1) + 's' : '-'}</td>
        `;
        tbody.appendChild(tr);
    });
}
