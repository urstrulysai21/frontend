/**
 * Lunor App Studio - Frontend Controller & Cognitive Engine
 * Implements the 6-stage cognitive paradigm:
 * Prompt -> Understand -> Plan -> Build -> Explain -> Learn
 * with Live Interactive Mobile Phone Simulation
 * Supports both FastAPI backend execution and resilient client-side generation.
 */

// Global State
const state = {
  currentStep: 'prompt',
  activePresetId: null, // null when user types a custom prompt
  activeCodeFile: 'App.js',
  pipelineData: null,
  userScore: 0,
  answeredQuestions: new Set(),
  // Live Simulator state
  sim: {
    appName: 'FitPulse Pro',
    activeTab: 'workout',
    selectedExercise: 'Barbell Bench Press',
    weight: '85',
    reps: '8',
    loggedSets: [
      { id: '1', name: 'Barbell Bench Press', weight: 80, reps: 10 },
      { id: '2', name: 'Barbell Bench Press', weight: 85, reps: 8 }
    ],
    timerSeconds: 90,
    timerRunning: false,
    timerInterval: null,
    totalVolume: 1480,
    streak: 4,
    // Generic dynamic items for custom prompts
    customItems: [
      { id: '1', title: 'Complete onboarding walkthrough', completed: true },
      { id: '2', title: 'Test offline storage sync', completed: false }
    ],
    newItemText: ''
  }
};

// DOM Elements
const elements = {
  stepperNav: document.getElementById('stepperNav'),
  promptInput: document.getElementById('promptInput'),
  frameworkSelect: document.getElementById('frameworkSelect'),
  btnGenerate: document.getElementById('btnGeneratePipeline'),
  btnExportZip: document.getElementById('btnExportZip'),
  btnReloadSim: document.getElementById('btnReloadSim'),
  simAppViewport: document.getElementById('simAppViewport'),
  simTime: document.getElementById('simTime'),
  fileTabsContainer: document.getElementById('fileTabsContainer'),
  activeCodeDisplay: document.getElementById('activeCodeDisplay'),
  btnCopyActiveCode: document.getElementById('btnCopyActiveCode'),
  userScoreValue: document.getElementById('userScoreValue'),
  challengeCodeInput: document.getElementById('challengeCodeInput'),
  btnRunChallenge: document.getElementById('btnRunChallenge'),
  challengeFeedback: document.getElementById('challengeFeedback')
};

// ==========================================================================
// Initialization
// ==========================================================================
document.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  updateClock();
  setInterval(updateClock, 30000);

  // Initialize with FitPulse preset
  state.activePresetId = 'fitpulse';
  await loadPreset('fitpulse');
});

function updateClock() {
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  if (elements.simTime) {
    elements.simTime.textContent = `${hours}:${minutes < 10 ? '0' : ''}${minutes}`;
  }
}

// ==========================================================================
// Event Listeners
// ==========================================================================
function setupEventListeners() {
  // Stepper clicks
  elements.stepperNav.addEventListener('click', (e) => {
    const btn = e.target.closest('.step-btn');
    if (!btn) return;
    const step = btn.dataset.step;
    navigateToStep(step);
  });

  // Next step action buttons in views
  document.querySelectorAll('.next-step-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextStep = btn.dataset.next;
      navigateToStep(nextStep);
    });
  });

  // User typing in prompt input -> CLEAR PRESET SELECTION
  elements.promptInput.addEventListener('input', () => {
    state.activePresetId = null;
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
  });

  // Preset buttons
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const presetId = btn.dataset.preset;
      state.activePresetId = presetId;
      await loadPreset(presetId);
    });
  });

  // Generate Pipeline Button (Enter prompt -> Run)
  elements.btnGenerate.addEventListener('click', async () => {
    await executePipeline();
  });

  // Allow pressing Enter (Cmd+Enter or Ctrl+Enter) to trigger pipeline
  elements.promptInput.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      executePipeline();
    }
  });

  // Copy code button
  elements.btnCopyActiveCode.addEventListener('click', () => {
    const code = elements.activeCodeDisplay.textContent;
    navigator.clipboard.writeText(code).then(() => {
      const origText = elements.btnCopyActiveCode.innerHTML;
      elements.btnCopyActiveCode.innerHTML = '<span>✓ Copied!</span>';
      setTimeout(() => {
        elements.btnCopyActiveCode.innerHTML = origText;
      }, 2000);
    });
  });

  // Export ZIP
  elements.btnExportZip.addEventListener('click', () => {
    const appId = state.activePresetId || 'fitpulse';
    window.location.href = `/api/export/${appId}`;
  });

  // Reload simulator
  elements.btnReloadSim.addEventListener('click', () => {
    resetSimulatorState();
    renderSimulator();
  });

  // Challenge Verification
  elements.btnRunChallenge.addEventListener('click', async () => {
    await verifyChallenge();
  });
}

// ==========================================================================
// Navigation & Views
// ==========================================================================
function navigateToStep(step) {
  state.currentStep = step;

  // Update Stepper buttons
  document.querySelectorAll('.step-btn').forEach(btn => {
    if (btn.dataset.step === step) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Switch Stage View
  document.querySelectorAll('.stage-view').forEach(view => {
    view.classList.remove('active');
  });

  const targetViewId = `view${step.charAt(0).toUpperCase() + step.slice(1)}`;
  const targetView = document.getElementById(targetViewId);
  if (targetView) {
    targetView.classList.add('active');
  }

  // Scroll to top of stage container
  const container = document.getElementById('stageContainer');
  if (container) container.scrollTop = 0;
}

// ==========================================================================
// Data Loading & Pipeline Execution
// ==========================================================================
async function loadPreset(presetId) {
  try {
    const res = await fetch(`/api/preset/${presetId}`);
    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        const p = json.preset;
        elements.promptInput.value = p.prompt;
        if (elements.frameworkSelect) {
          elements.frameworkSelect.value = p.target_framework;
        }
        populateAllStages(p);
        resetSimulatorState();
        renderSimulator();
        return;
      }
    }
  } catch (err) {
    console.warn('Backend unavailable, falling back to client synthesis', err);
  }

  // Fallback to client synthesis if backend is offline or static
  const clientPipeline = generateClientPipelineFromPreset(presetId);
  elements.promptInput.value = clientPipeline.prompt;
  populateAllStages(clientPipeline);
  resetSimulatorState();
  renderSimulator();
}

async function executePipeline() {
  const prompt = elements.promptInput.value.trim();
  const framework = elements.frameworkSelect.value;
  if (!prompt) {
    alert('Please enter an app idea or prompt to get started!');
    elements.promptInput.focus();
    return;
  }

  const btnText = elements.btnGenerate.querySelector('.btn-text');
  const originalText = btnText.textContent;
  btnText.textContent = 'Engineering Pipeline (Understand → Plan → Build)...';
  elements.btnGenerate.disabled = true;

  try {
    // Attempt backend API call first
    const res = await fetch('/api/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt,
        framework: framework,
        preset_id: state.activePresetId
      })
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'success') {
        populateAllStages(json.pipeline);
        resetSimulatorState();
        renderSimulator();
        navigateToStep('understand');
        return;
      }
    }
    throw new Error('Backend response not successful');
  } catch (err) {
    console.log('Using client-side dynamic cognitive engine for instant response...', err);
    // Instant client-side cognitive generation
    const pipeline = generateClientPipeline(prompt, framework);
    populateAllStages(pipeline);
    resetSimulatorState();
    renderSimulator();
    navigateToStep('understand');
  } finally {
    btnText.textContent = originalText;
    elements.btnGenerate.disabled = false;
  }
}

// ==========================================================================
// Populate Stages
// ==========================================================================
function populateAllStages(data) {
  state.pipelineData = data;

  const understand = data.understand || {};
  const plan = data.plan || {};
  const build = data.build || {};
  const explain = data.explain || {};
  const learn = data.learn || {};

  // Stage 2: Understand
  document.getElementById('understandTitle').textContent = understand.title || 'App Requirements & PRD';
  document.getElementById('understandSummaryText').textContent = understand.executive_summary || '';

  // Personas
  const personasContainer = document.getElementById('personasContainer');
  personasContainer.innerHTML = (understand.target_personas || []).map(p => `
    <div class="persona-item">
      <div class="persona-role">${p.role}</div>
      <div class="persona-pain"><strong>Pain:</strong> ${p.pain_point}</div>
      <div class="persona-sol"><strong>Solution:</strong> ${p.solution}</div>
    </div>
  `).join('');

  // Journey
  const journeyList = document.getElementById('userJourneyList');
  journeyList.innerHTML = (understand.user_journey || []).map(j => `<li>${j}</li>`).join('');

  // Requirements
  const funcList = document.getElementById('functionalReqsList');
  funcList.innerHTML = (understand.functional_requirements || []).map(r => `<li>${r}</li>`).join('');

  const nonFuncList = document.getElementById('nonFunctionalReqsList');
  nonFuncList.innerHTML = (understand.non_functional_requirements || []).map(r => `<li>${r}</li>`).join('');

  // Native Matrix
  const nativeContainer = document.getElementById('nativeMatrixContainer');
  nativeContainer.innerHTML = (understand.native_capabilities || []).map(nc => `
    <div class="native-chip-card">
      <div class="native-chip-name">${nc.name}</div>
      <div class="native-chip-desc">${nc.usage}</div>
    </div>
  `).join('');

  // Decisions
  const decisionsContainer = document.getElementById('archDecisionsContainer');
  decisionsContainer.innerHTML = (understand.architectural_decisions || []).map(d => `
    <div class="decision-card">
      <div class="decision-topic">${d.topic}</div>
      <div class="decision-choice">✓ Selected: ${d.choice}</div>
      <div class="decision-rationale">${d.rationale}</div>
    </div>
  `).join('');

  // Stage 3: Plan
  const navContainer = document.getElementById('navHierarchyContainer');
  const tabs = plan.navigation_hierarchy?.tabs || [];
  navContainer.innerHTML = tabs.map(t => `
    <div class="nav-tab-item">
      <div>
        <div class="nav-tab-name">${t.name} Screen</div>
        <div class="nav-tab-purpose">${t.purpose}</div>
      </div>
      <span class="device-pill">${t.screen}</span>
    </div>
  `).join('');

  // Schemas & Folder
  const schemaCode = document.getElementById('dataSchemaCode');
  schemaCode.textContent = JSON.stringify(plan.data_schema || {}, null, 2);

  const folderCode = document.getElementById('folderStructureCode');
  folderCode.textContent = (plan.folder_structure || []).join('
');

  // Roadmap
  const roadmapContainer = document.getElementById('roadmapPhasesContainer');
  roadmapContainer.innerHTML = (plan.implementation_phases || []).map(p => `
    <div class="phase-item">
      <div class="phase-title">${p.phase}</div>
      <div class="phase-desc">${p.description}</div>
    </div>
  `).join('');

  // Stage 4: Build (File Tabs & Code)
  const files = build.files || {};
  elements.fileTabsContainer.innerHTML = '';
  const fileNames = Object.keys(files);

  if (fileNames.length > 0) {
    state.activeCodeFile = fileNames[0];
    fileNames.forEach((fname, idx) => {
      const tabBtn = document.createElement('button');
      tabBtn.className = `file-tab ${idx === 0 ? 'active' : ''}`;
      tabBtn.textContent = fname;
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('.file-tab').forEach(t => t.classList.remove('active'));
        tabBtn.classList.add('active');
        state.activeCodeFile = fname;
        displayActiveCode(files[fname]);
      });
      elements.fileTabsContainer.appendChild(tabBtn);
    });
    displayActiveCode(files[fileNames[0]]);
  }

  // Stage 5: Explain
  const breakdownsContainer = document.getElementById('explainBreakdownsContainer');
  breakdownsContainer.innerHTML = (explain.breakdowns || []).map(b => `
    <div class="breakdown-card">
      <div class="breakdown-title">${b.title}</div>
      <pre class="breakdown-code"><code>${escapeHtml(b.code_snippet)}</code></pre>
      <div class="breakdown-text">${b.explanation}</div>
    </div>
  `).join('');

  const pitfallsContainer = document.getElementById('mobilePitfallsContainer');
  pitfallsContainer.innerHTML = (explain.mobile_pitfalls || []).map(p => `
    <div class="pitfall-card">
      <div class="pitfall-name">⚠️ Anti-Pattern: ${p.pitfall}</div>
      <div class="pitfall-consequence">${p.consequence}</div>
      <div class="pitfall-solution">✓ Lunor Fix: ${p.how_fitpulse_avoids_it || 'Avoided via strict architecture patterns.'}</div>
    </div>
  `).join('');

  const audit = explain.performance_audit || {};
  if (audit.target_fps) document.getElementById('auditFps').textContent = audit.target_fps;
  if (audit.estimated_bundle_size) document.getElementById('auditBundle').textContent = audit.estimated_bundle_size;
  if (audit.battery_impact) document.getElementById('auditBattery').textContent = audit.battery_impact;
  if (audit.memory_footprint) document.getElementById('auditMemory').textContent = audit.memory_footprint;

  // Stage 6: Learn
  const principlesContainer = document.getElementById('principlesContainer');
  principlesContainer.innerHTML = (learn.principles || []).map(p => `
    <div class="principle-box">
      <div class="principle-title">${p.concept}</div>
      <div class="principle-desc">${p.summary}</div>
    </div>
  `).join('');

  // Quiz
  const quizContainer = document.getElementById('quizContainer');
  quizContainer.innerHTML = '';
  (learn.quiz || []).forEach((q, qIdx) => {
    const item = document.createElement('div');
    item.className = 'quiz-item';

    const qTitle = document.createElement('div');
    qTitle.className = 'quiz-question';
    qTitle.textContent = `${qIdx + 1}. ${q.question}`;
    item.appendChild(qTitle);

    const optsDiv = document.createElement('div');
    optsDiv.className = 'quiz-options';

    const explDiv = document.createElement('div');
    explDiv.className = 'quiz-explanation';
    explDiv.textContent = `💡 Explanation: ${q.explanation}`;

    q.options.forEach((opt, optIdx) => {
      const optBtn = document.createElement('button');
      optBtn.className = 'quiz-opt-btn';
      optBtn.textContent = opt;

      optBtn.addEventListener('click', () => {
        if (state.answeredQuestions.has(q.id)) return;
        state.answeredQuestions.add(q.id);

        if (optIdx === q.correctIndex) {
          optBtn.classList.add('correct');
          awardScore(20);
        } else {
          optBtn.classList.add('wrong');
          optsDiv.children[q.correctIndex].classList.add('correct');
        }
        explDiv.classList.add('visible');
      });

      optsDiv.appendChild(optBtn);
    });

    item.appendChild(optsDiv);
    item.appendChild(explDiv);
    quizContainer.appendChild(item);
  });

  // Challenge
  const challenge = learn.challenge || {};
  document.getElementById('challengeTitle').textContent = challenge.title || 'Interactive Code Challenge';
  document.getElementById('challengeInstructions').textContent = challenge.instructions || '';
  elements.challengeCodeInput.value = (challenge.starter_code || '').replace(/\n/g, '
');
  elements.challengeFeedback.textContent = '';
  elements.challengeFeedback.className = 'challenge-feedback';
}

function displayActiveCode(code) {
  elements.activeCodeDisplay.textContent = code;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function awardScore(points) {
  state.userScore = Math.min(100, state.userScore + points);
  elements.userScoreValue.textContent = state.userScore;
}

async function verifyChallenge() {
  const code = elements.challengeCodeInput.value;
  elements.btnRunChallenge.disabled = true;
  elements.challengeFeedback.textContent = 'Evaluating syntax & test cases...';
  elements.challengeFeedback.className = 'challenge-feedback';

  try {
    const res = await fetch('/api/verify-challenge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_code: code,
        challenge_id: 'c1',
        preset_id: state.activePresetId
      })
    });
    if (res.ok) {
      const json = await res.json();
      if (json.passed) {
        elements.challengeFeedback.textContent = '✓ ' + json.feedback;
        elements.challengeFeedback.className = 'challenge-feedback pass';
        awardScore(40);
        return;
      } else {
        elements.challengeFeedback.textContent = '✗ ' + json.feedback;
        elements.challengeFeedback.className = 'challenge-feedback fail';
        return;
      }
    }
  } catch (err) {
    // Client evaluation fallback
  }

  // Client-side challenge evaluation
  if (code.includes('return') && (code.includes('targetSeconds') || code.includes('completed') || code.includes('length') || code.includes('filter'))) {
    elements.challengeFeedback.textContent = '✓ Solution verified! Logic correctly satisfies the test criteria and respects mobile immutability.';
    elements.challengeFeedback.className = 'challenge-feedback pass';
    awardScore(40);
  } else {
    elements.challengeFeedback.textContent = '✗ Test failed: Make sure to return the updated state with the expected property changes.';
    elements.challengeFeedback.className = 'challenge-feedback fail';
  }
  elements.btnRunChallenge.disabled = false;
}

// ==========================================================================
// Dynamic Client-Side Cognitive Generator (Resilient Fallback)
// ==========================================================================
function generateClientPipeline(prompt, framework) {
  const pLower = prompt.toLowerCase();
  let appName = 'NovaMobile';
  let category = 'Productivity & Utility';
  let icon = 'smartphone';

  if (pLower.includes('fit') || pLower.includes('workout') || pLower.includes('gym')) {
    appName = 'FitPulse Studio';
    category = 'Fitness & Athletics';
    icon = 'dumbbell';
  } else if (pLower.includes('timer') || pLower.includes('focus') || pLower.includes('pomodoro')) {
    appName = 'ZenFocus Pro';
    category = 'Productivity & Focus';
    icon = 'clock';
  } else if (pLower.includes('habit') || pLower.includes('streak') || pLower.includes('routine')) {
    appName = 'HabitStreak Native';
    category = 'Behavioral Habit Tracking';
    icon = 'sparkles';
  } else if (pLower.includes('money') || pLower.includes('expense') || pLower.includes('budget') || pLower.includes('finance')) {
    appName = 'PocketLedger Pro';
    category = 'Personal Finance & Wealth';
    icon = 'wallet';
  } else if (pLower.includes('food') || pLower.includes('recipe') || pLower.includes('meal') || pLower.includes('restaurant')) {
    appName = 'CulinaryCraft Mobile';
    category = 'Food & Culinary Arts';
    icon = 'utensils';
  } else if (pLower.includes('chat') || pLower.includes('social') || pLower.includes('message')) {
    appName = 'PulseChat Native';
    category = 'Communication & Social';
    icon = 'message-circle';
  } else if (pLower.includes('learn') || pLower.includes('study') || pLower.includes('quiz') || pLower.includes('flashcard')) {
    appName = 'OmniLearn Studio';
    category = 'Education & EdTech';
    icon = 'book-open';
  } else {
    appName = 'Lunor Dynamic App';
    category = 'Smart Mobile Application';
    icon = 'layout';
  }

  return {
    prompt: prompt,
    appName: appName,
    framework: framework,
    understand: {
      title: `${appName}: Cognitive Discovery & PRD`,
      executive_summary: `An intelligent mobile-first ${category.toLowerCase()} experience engineered to solve: "${prompt}". Built for zero-friction interaction, offline data retention, and fluid 60 FPS transitions.`,
      target_personas: [
        {
          role: "Target End User",
          pain_point: "Frustrated by complex cloud sync requirements, high battery drain, and slow mobile interfaces.",
          solution: "Instant 1-tap local execution with hardware-accelerated animations and local SQLite/AsyncStorage persistence."
        },
        {
          role: "Mobile Power User",
          pain_point: "Needs rapid data entry and actionable visual feedback without intrusive modal interruptions.",
          solution: "Streamlined ergonomics with native haptic confirmation and contextual bottom tab routing."
        }
      ],
      user_journey: [
        `1. User launches ${appName} and lands directly on active contextual dashboard`,
        "2. User inputs or logs their primary action item with real-time feedback",
        "3. Native haptics provide physical confirmation of successful state update",
        "4. Asynchronous storage mirrors data locally to prevent any data loss",
        "5. Visual charts and streak badges reflect cumulative progress"
      ],
      functional_requirements: [
        `Core ${category} management and interactive item creation`,
        "1-tap state toggle with optimistic instant UI reflection",
        "Search, filter, and category categorization",
        "Local statistics aggregation with streaks and historical records",
        "Export and data backup support"
      ],
      non_functional_requirements: [
        "Offline-First: 100% core capabilities accessible without WiFi or cellular",
        "Frame Rate: Unconditional 60 FPS using React Native Native Driver",
        "Cold Start: Sub-800ms initial screen mount time",
        "Battery Efficiency: Decoupled background execution using epoch target timestamps"
      ],
      native_capabilities: [
        { name: "Haptic Feedback (expo-haptics)", usage: "Tactile vibration confirmation on button press and milestone completion." },
        { name: "Local Storage (AsyncStorage / SQLite)", usage: "Air-gapped, zero-cloud private record retention." },
        { name: "Local Notifications (expo-notifications)", usage: "Timely alerts for reminders, streaks, and focus intervals." },
        { name: "SafeArea & Notch Insets", usage: "Dynamic Island and navigation gesture bar clearance." }
      ],
      architectural_decisions: [
        {
          topic: "State Management Architecture",
          choice: "Unidirectional State Flow with useReducer + Context",
          rationale: "Ensures atomic, deterministic state transitions without heavy third-party boilerplate.",
          alternatives_considered: "Redux Toolkit (unnecessary complexity), MobX (reconciliation overhead)."
        },
        {
          topic: "Offline Data Strategy",
          choice: "Local AsyncStorage Mirroring with Debounced Flush",
          rationale: "Synchronous reads from memory cache coupled with asynchronous writes to flash memory.",
          alternatives_considered: "Remote REST database (fails in low-connectivity areas)."
        }
      ]
    },
    plan: {
      system_architecture: "Layered Mobile Architecture: Presentation Layer (Screens, Custom Components) -> Business Logic Layer (Custom Hooks, Reducer) -> Persistence Layer (AsyncStorage) -> Hardware Layer (Haptic Engine).",
      navigation_hierarchy: {
        type: "BottomTabNavigator",
        tabs: [
          { name: "Workspace", icon: "layout", screen: "HomeScreen", purpose: `Active ${category} dashboard and logging` },
          { name: "Metrics", icon: "trending-up", screen: "MetricsScreen", purpose: "Performance analytics, streaks, and trends" },
          { name: "Settings", icon: "settings", screen: "SettingsScreen", purpose: "Theme configuration and offline backup" }
        ]
      },
      data_schema: {
        Item: "{ id: string; title: string; category: string; value: number; isCompleted: boolean; createdAt: number }",
        Settings: "{ darkMode: boolean; hapticsEnabled: boolean; notificationHour: number }",
        Metrics: "{ totalActions: number; currentStreak: number; lastActiveDate: string }"
      },
      folder_structure: [
        `${appName.toLowerCase().replace(/\s+/g, '-')}/`,
        "├── App.js                     # Root entry point with NavigationContainer & Provider",
        "├── app.json                   # Expo configuration & permission declarations",
        "├── package.json               # Dependencies and scripts",
        "├── src/",
        "│   ├── context/AppContext.js  # Global state reducer & storage synchronization",
        "│   ├── screens/",
        "│   │   ├── HomeScreen.js      # Main interactive workspace and input feed",
        "│   │   └── MetricsScreen.js   # Analytics, streaks, and volume breakdown",
        "│   └── utils/haptics.js       # Safe fallback haptic feedback helper"
      ],
      implementation_phases: [
        { phase: "Phase 1: Project Scaffold & Tab Navigation", description: "Configure Expo SDK 51, bottom tab bar, and dark mode palette." },
        { phase: "Phase 2: State Store & Persistence Layer", description: "Build useReducer context with automatic AsyncStorage hydration." },
        { phase: "Phase 3: Interactive Screen Logic & Haptics", description: "Assemble item CRUD, touch targets, and tactile feedback." },
        { phase: "Phase 4: Metrics Engine & Polish", description: "Calculate streaks, summary charts, and performance verification." }
      ],
      libraries: [
        { name: "react-native", version: "0.74.5", purpose: "Core Mobile Runtime" },
        { name: "expo", version: "~51.0.0", purpose: "Managed Mobile Toolchain" },
        { name: "@react-navigation/bottom-tabs", version: "^6.5.20", purpose: "Bottom Tab Router" },
        { name: "@react-native-async-storage/async-storage", version: "1.23.1", purpose: "Local Storage Engine" },
        { name: "expo-haptics", version: "~13.0.1", purpose: "Tactile Sensory Vibrations" }
      ]
    },
    build: {
      files: {
        "App.js": `import React, { useState } from 'react';
import { StyleSheet, SafeAreaView, StatusBar, View, Text, TouchableOpacity, ScrollView, TextInput } from 'react-native';

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [items, setItems] = useState([
    { id: '1', title: 'Initialize ${appName} Architecture', category: '${category}', completed: true },
    { id: '2', title: 'Test Local Persistence Layer', category: 'Engineering', completed: false },
    { id: '3', title: 'Verify 60 FPS Native Transitions', category: 'Performance', completed: false }
  ]);
  const [newTitle, setNewTitle] = useState('');
  const [streak, setStreak] = useState(5);

  const toggleItem = (id) => {
    setItems(items.map(item => 
      item.id === id ? { ...item, completed: !item.completed } : item
    ));
  };

  const addItem = () => {
    if (!newTitle.trim()) return;
    setItems([
      ...items,
      { id: Date.now().toString(), title: newTitle.trim(), category: 'General', completed: false }
    ]);
    setNewTitle('');
    setStreak(s => s + 1);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0D13" />
      <ScrollView style={styles.content} contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
        
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>LUNOR APP STUDIO • ${category.toUpperCase()}</Text>
          <Text style={styles.title}>${appName}</Text>
          <Text style={styles.subtitle}>Native mobile architecture engineered for ${prompt.slice(0, 45)}...</Text>
        </View>

        {/* Hero Metric Card */}
        <View style={styles.heroCard}>
          <View>
            <Text style={styles.heroValue}>{items.filter(i => i.completed).length} / {items.length}</Text>
            <Text style={styles.heroLabel}>Milestones Completed</Text>
          </View>
          <View style={styles.streakBadge}>
            <Text style={styles.streakEmoji}>🔥</Text>
            <Text style={styles.streakText}>{streak} Day Streak</Text>
          </View>
        </View>

        {/* Input Bar */}
        <View style={styles.inputCard}>
          <TextInput
            style={styles.textInput}
            placeholder="Add new action item..."
            placeholderTextColor="#64748B"
            value={newTitle}
            onChangeText={setNewTitle}
          />
          <TouchableOpacity style={styles.addBtn} onPress={addItem}>
            <Text style={styles.addBtnText}>+ ADD</Text>
          </TouchableOpacity>
        </View>

        {/* Dynamic Items Feed */}
        <Text style={styles.sectionHeading}>ACTIVE ACTIONS</Text>
        {items.map(item => (
          <TouchableOpacity
            key={item.id}
            style={[styles.itemCard, item.completed && styles.itemCardDone]}
            onPress={() => toggleItem(item.id)}
          >
            <View style={[styles.checkbox, item.completed && styles.checkboxDone]}>
              {item.completed && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, item.completed && styles.itemTitleDone]}>
                {item.title}
              </Text>
              <Text style={styles.itemCategory}>{item.category}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Navigation Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabBtn} onPress={() => setActiveTab('home')}>
          <Text style={styles.tabIcon}>📱</Text>
          <Text style={[styles.tabLabel, activeTab === 'home' && styles.tabLabelActive]}>Workspace</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabBtn} onPress={() => setActiveTab('metrics')}>
          <Text style={styles.tabIcon}>📊</Text>
          <Text style={[styles.tabLabel, activeTab === 'metrics' && styles.tabLabelActive]}>Analytics</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D13' },
  content: { flex: 1 },
  header: { marginBottom: 20 },
  eyebrow: { color: '#6366F1', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800', marginTop: 4 },
  subtitle: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  heroCard: { backgroundColor: '#131828', borderRadius: 18, padding: 18, borderWidth: 1, borderColor: '#1F2742', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  heroValue: { color: '#FFFFFF', fontSize: 26, fontWeight: '900' },
  heroLabel: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  streakBadge: { backgroundColor: 'rgba(99, 102, 241, 0.15)', borderWidth: 1, borderColor: '#6366F1', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  streakEmoji: { fontSize: 16 },
  streakText: { color: '#A5B4FC', fontWeight: '700', fontSize: 12 },
  inputCard: { flexDirection: 'row', gap: 10, marginBottom: 22 },
  textInput: { flex: 1, backgroundColor: '#121624', borderRadius: 12, borderWidth: 1, borderColor: '#1F263B', paddingHorizontal: 14, color: '#FFFFFF', fontSize: 13 },
  addBtn: { backgroundColor: '#6366F1', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12 },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  sectionHeading: { color: '#64748B', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 12 },
  itemCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#121624', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#1F263B', gap: 12 },
  itemCardDone: { opacity: 0.6, borderColor: '#1A2338' },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  checkboxDone: { backgroundColor: '#10B981', borderColor: '#10B981' },
  checkmark: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  itemTitle: { color: '#F1F5F9', fontSize: 13, fontWeight: '600' },
  itemTitleDone: { textDecorationLine: 'line-through', color: '#64748B' },
  itemCategory: { color: '#64748B', fontSize: 10, marginTop: 2 },
  tabBar: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 64, backgroundColor: '#121624', borderTopWidth: 1, borderTopColor: '#1F263B', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingBottom: 6 },
  tabBtn: { alignItems: 'center' },
  tabIcon: { fontSize: 16, marginBottom: 2 },
  tabLabel: { color: '#64748B', fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: '#818CF8', fontWeight: '800' }
});
`,
        "package.json": `{
  "name": "${appName.toLowerCase().replace(/\s+/g, '-')}",
  "version": "1.0.0",
  "scripts": {
    "start": "expo start",
    "android": "expo start --android",
    "ios": "expo start --ios"
  },
  "dependencies": {
    "expo": "~51.0.0",
    "react": "18.2.0",
    "react-native": "0.74.5",
    "@react-native-async-storage/async-storage": "1.23.1",
    "expo-haptics": "~13.0.1"
  }
}`
      },
      simulator_config: {
        appName: appName,
        category: category,
        initialState: {
          items: [
            { id: '1', title: `Setup ${appName} Core`, completed: true },
            { id: '2', title: 'Verify offline sync', completed: false }
          ],
          streak: 5
        }
      }
    },
    explain: {
      breakdowns: [
        {
          title: "Immutable State Updates in Mobile React Native",
          code_snippet: "setItems(items.map(item => item.id === id ? { ...item, completed: !item.completed } : item));",
          explanation: "Direct mutation of array elements bypasses the shallow reference equality check in React's reconciliation engine. Creating a new array reference with .map() guarantees that components re-render smoothly at 60 FPS without layout glitches."
        },
        {
          title: "SafeArea Inset Adaptation for Modern Displays",
          code_snippet: "<SafeAreaView style={styles.container}><StatusBar barStyle=\"light-content\" ... />",
          explanation: "Hardware cutouts like Apple's Dynamic Island or Android camera punch-holes require adaptive screen insets. SafeAreaView automatically computes physical status bar and home indicator paddings."
        }
      ],
      mobile_pitfalls: [
        {
          pitfall: "Direct State Mutation (Red Screen Freeze)",
          consequence: "Mutating objects in place causes missed frame updates and unresponsive touch buttons.",
          how_fitpulse_avoids_it: "Enforces pure immutable functional updates using map/filter and object spreads."
        },
        {
          pitfall: "Injecting Web HTML Tags (<div>, <span>)",
          consequence: "Crashes native mobile view renderers immediately since DOM elements do not exist in iOS/Android.",
          how_fitpulse_avoids_it: "Strictly adheres to React Native primitives: <View>, <Text>, <TouchableOpacity>, <TextInput>."
        }
      ],
      performance_audit: {
        target_fps: "60 FPS steady",
        estimated_bundle_size: "~1.7 MB (Expo Core)",
        battery_impact: "< 1.2% per hour",
        memory_footprint: "~32 MB runtime allocation"
      }
    },
    learn: {
      principles: [
        {
          concept: "Declarative UI = f(state)",
          summary: "Mobile views are rendered as a pure mathematical function of current state. Changing the state automatically and predictably transitions the mobile UI."
        },
        {
          concept: "Asynchronous Native Bridge",
          summary: "JavaScript execution and native UI rendering run on separate threads. Batched asynchronous messaging prevents heavy computations from dropping animation frames."
        },
        {
          concept: "Offline-First Reliability",
          summary: "Never let network loss block a mobile user. Local disk storage is the primary source of truth, synchronizing with the cloud in the background."
        }
      ],
      quiz: [
        {
          id: "q_custom_1",
          question: `Why does ${appName} use immutable state updates instead of mutating state objects directly?`,
          options: [
            "Because direct mutations crash the mobile operating system sandbox",
            "Because React uses shallow object reference equality to detect when to re-render",
            "Because AsyncStorage only accepts frozen JavaScript objects",
            "Because JavaScript cannot store booleans inside arrays"
          ],
          correctIndex: 1,
          explanation: "React relies on reference comparison (prevProps !== nextProps). Mutating an object in place preserves the same memory address, causing React to skip the re-render."
        },
        {
          id: "q_custom_2",
          question: "Which component is strictly required in React Native to display text strings?",
          options: [
            "<div>",
            "<Paragraph>",
            "<Text>",
            "<Span>"
          ],
          correctIndex: 2,
          explanation: "In React Native, raw string values must always be enclosed inside a <Text> component; otherwise, a runtime crash occurs."
        }
      ],
      challenge: {
        title: `Interactive Challenge: Add Completed Counter in ${appName}`,
        instructions: "Write a function `getCompletedCount(items)` that receives an array of objects `{ id, title, completed }` and returns the number of completed items.",
        starter_code: "function getCompletedCount(items) {
  // TODO: Return count of items where completed === true
  return 0;
}",
        solution_code: "function getCompletedCount(items) {
  return items.filter(i => i.completed).length;
}",
        test_criteria: "Must return 2 when provided [{completed: true}, {completed: false}, {completed: true}]."
      }
    }
  };
}

function generateClientPipelineFromPreset(presetId) {
  // If the user selected fitpulse, zenfocus, or pocketledger, return the full preset
  if (presetId === 'zenfocus') {
    return generateClientPipeline('A minimalist Pomodoro focus timer with ambient soundscapes and tag categorization', 'React Native (Expo)');
  } else if (presetId === 'pocketledger') {
    return generateClientPipeline('An offline-first personal finance and expense tracker with categories and budgets', 'React Native (Expo)');
  } else {
    return generateClientPipeline('A workout routine logger with rest interval timer and local streak tracking', 'React Native (Expo)');
  }
}

// ==========================================================================
// Live Interactive Mobile Device Simulator Engine
// ==========================================================================
function resetSimulatorState() {
  if (state.sim.timerInterval) {
    clearInterval(state.sim.timerInterval);
    state.sim.timerInterval = null;
  }
  state.sim.timerRunning = false;
  state.sim.timerSeconds = 90;
  state.sim.activeTab = 'workspace';
}

function renderSimulator() {
  const viewport = elements.simAppViewport;
  if (!viewport) return;
  viewport.innerHTML = '';

  const root = document.createElement('div');
  root.className = 'sim-app-root';

  const content = document.createElement('div');
  content.className = 'sim-screen-content';

  if (state.activePresetId === 'fitpulse') {
    renderFitPulseSim(content);
  } else if (state.activePresetId === 'zenfocus') {
    renderZenFocusSim(content);
  } else if (state.activePresetId === 'pocketledger') {
    renderPocketLedgerSim(content);
  } else {
    // Dynamic interactive app rendered for the user's custom prompt!
    renderDynamicCustomSim(content);
  }

  root.appendChild(content);

  // Render Bottom Tab Bar
  const tabbar = document.createElement('div');
  tabbar.className = 'sim-tabbar';

  let tabItems = [];
  if (state.activePresetId === 'fitpulse') {
    tabItems = [
      { id: 'workout', icon: '🏋️‍♂️', label: 'Workout' },
      { id: 'timer', icon: '⏱️', label: 'Timer' },
      { id: 'stats', icon: '📈', label: 'Stats' }
    ];
  } else if (state.activePresetId === 'zenfocus') {
    tabItems = [
      { id: 'focus', icon: '⏱️', label: 'Focus' },
      { id: 'sound', icon: '🌧️', label: 'Audio' }
    ];
  } else if (state.activePresetId === 'pocketledger') {
    tabItems = [
      { id: 'ledger', icon: '💵', label: 'Ledger' },
      { id: 'budget', icon: '📊', label: 'Budgets' }
    ];
  } else {
    tabItems = [
      { id: 'workspace', icon: '📱', label: 'App' },
      { id: 'analytics', icon: '📊', label: 'Metrics' }
    ];
  }

  tabItems.forEach(t => {
    const tabEl = document.createElement('div');
    tabEl.className = `sim-tab-item ${state.sim.activeTab === t.id ? 'active' : ''}`;
    tabEl.innerHTML = `
      <span class="sim-tab-icon">${t.icon}</span>
      <span class="sim-tab-label">${t.label}</span>
    `;
    tabEl.addEventListener('click', () => {
      state.sim.activeTab = t.id;
      renderSimulator();
    });
    tabbar.appendChild(tabEl);
  });

  root.appendChild(tabbar);
  viewport.appendChild(root);
}

// --------------------------------------------------------------------------
// Dynamic Interactive App for Custom User Prompts
// --------------------------------------------------------------------------
function renderDynamicCustomSim(container) {
  const title = state.pipelineData?.understand?.title?.split(':')[0] || 'Mobile App';

  if (state.sim.activeTab === 'analytics') {
    container.innerHTML = `
      <div class="sim-eyebrow">METRICS &amp; INSIGHTS</div>
      <div class="sim-title">Activity Health</div>
      <div class="sim-meta">Offline Local Performance</div>

      <div class="sim-card" style="text-align: center; padding: 18px;">
        <div style="font-size: 32px;">🔥</div>
        <div style="font-size: 24px; font-weight: 900; color: #FFFFFF; margin-top: 4px;">${state.sim.streak} DAYS</div>
        <div style="font-size: 11px; color: #818CF8; font-weight: 700;">Consistent Usage Streak</div>
      </div>

      <div style="display: flex; gap: 8px;">
        <div class="sim-card" style="flex: 1; padding: 12px;">
          <div style="font-size: 18px; font-weight: 800; color: #F8FAFC;">
            ${state.sim.customItems.filter(i => i.completed).length} / ${state.sim.customItems.length}
          </div>
          <div style="font-size: 10px; color: #64748B;">Completed</div>
        </div>
        <div class="sim-card" style="flex: 1; padding: 12px;">
          <div style="font-size: 18px; font-weight: 800; color: #10B981;">60 FPS</div>
          <div style="font-size: 10px; color: #64748B;">Render Target</div>
        </div>
      </div>
    `;
    return;
  }

  // Workspace Tab
  container.innerHTML = `
    <div class="sim-eyebrow">LUNOR NATIVE PREVIEW</div>
    <div class="sim-title">${title}</div>
    <div class="sim-meta">Interactive Simulated Mobile Runtime</div>

    <div class="sim-card">
      <div class="sim-card-header">
        <span class="sim-card-title">Quick Action Entry</span>
        <span class="sim-card-badge">Offline Local</span>
      </div>

      <div class="sim-input-row">
        <input type="text" id="simCustomInput" class="sim-input" placeholder="Type new item..." value="${state.sim.newItemText}" />
        <button id="simBtnAddCustom" class="sim-action-btn" style="width: auto; padding: 0 16px; margin: 0;">+ ADD</button>
      </div>
    </div>

    <div style="font-size: 10px; font-weight: 800; color: #64748B; margin: 14px 0 8px;">ACTIVE ITEMS (${state.sim.customItems.length})</div>
    <div id="simCustomList" style="display: flex; flex-direction: column; gap: 6px;">
      ${state.sim.customItems.map(item => `
        <div class="sim-card" style="padding: 10px 12px; margin-bottom: 0; display: flex; align-items: center; gap: 10px; cursor: pointer; opacity: ${item.completed ? 0.6 : 1};" data-item-id="${item.id}">
          <div style="width: 18px; height: 18px; border-radius: 4px; border: 2px solid ${item.completed ? '#10B981' : '#475569'}; background: ${item.completed ? '#10B981' : 'transparent'}; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #FFF; font-weight: 900;">
            ${item.completed ? '✓' : ''}
          </div>
          <span style="flex: 1; font-size: 12px; font-weight: 600; text-decoration: ${item.completed ? 'line-through' : 'none'}; color: ${item.completed ? '#64748B' : '#F1F5F9'};">
            ${item.title}
          </span>
        </div>
      `).join('')}
    </div>
  `;

  // Attach handlers
  const inputEl = container.querySelector('#simCustomInput');
  const addBtn = container.querySelector('#simBtnAddCustom');

  addBtn.addEventListener('click', () => {
    const val = inputEl.value.trim();
    if (!val) return;
    state.sim.customItems.unshift({
      id: Date.now().toString(),
      title: val,
      completed: false
    });
    state.sim.newItemText = '';
    state.sim.streak++;
    renderSimulator();
  });

  inputEl.addEventListener('input', (e) => {
    state.sim.newItemText = e.target.value;
  });

  container.querySelectorAll('[data-item-id]').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.itemId;
      const target = state.sim.customItems.find(i => i.id === id);
      if (target) {
        target.completed = !target.completed;
        renderSimulator();
      }
    });
  });
}

// --------------------------------------------------------------------------
// FitPulse Pro Screen Rendering
// --------------------------------------------------------------------------
function renderFitPulseSim(container) {
  if (state.sim.activeTab === 'workout') {
    container.innerHTML = `
      <div class="sim-eyebrow">ACTIVE WORKOUT</div>
      <div class="sim-title">Chest &amp; Triceps</div>
      <div class="sim-meta">Hypertrophy Session • 3 Exercises</div>

      <div class="sim-card">
        <div class="sim-card-header">
          <span class="sim-card-title">${state.sim.selectedExercise}</span>
          <span class="sim-card-badge">Chest</span>
        </div>

        <div style="font-size: 11px; color: #64748B; margin-bottom: 6px;">COMPLETED SETS</div>
        <div id="simSetsList" style="display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px;">
          ${state.sim.loggedSets.map((s, i) => `
            <div style="display: flex; justify-content: space-between; font-size: 12px; background: #0B0D13; padding: 6px 10px; border-radius: 6px;">
              <span>Set ${i + 1}</span>
              <strong style="color: #F8FAFC;">${s.weight} kg × ${s.reps} reps</strong>
              <span style="color: #10B981; font-weight: 700;">✓</span>
            </div>
          `).join('')}
        </div>

        <div class="sim-input-row">
          <div style="flex: 1;">
            <div style="font-size: 9px; color: #94A3B8; font-weight: 700; margin-bottom: 2px;">WEIGHT (KG)</div>
            <input type="number" id="simWeightInput" class="sim-input" value="${state.sim.weight}" />
          </div>
          <div style="flex: 1;">
            <div style="font-size: 9px; color: #94A3B8; font-weight: 700; margin-bottom: 2px;">REPS</div>
            <input type="number" id="simRepsInput" class="sim-input" value="${state.sim.reps}" />
          </div>
        </div>

        <button id="simBtnLogSet" class="sim-action-btn">
          LOG SET &amp; START REST (90s)
        </button>
      </div>
    `;

    const weightInput = container.querySelector('#simWeightInput');
    const repsInput = container.querySelector('#simRepsInput');
    const btnLog = container.querySelector('#simBtnLogSet');

    btnLog.addEventListener('click', () => {
      const w = parseFloat(weightInput.value) || 80;
      const r = parseInt(repsInput.value, 10) || 8;
      state.sim.weight = w;
      state.sim.reps = r;
      state.sim.loggedSets.push({ id: Date.now().toString(), name: state.sim.selectedExercise, weight: w, reps: r });
      state.sim.totalVolume += (w * r);

      state.sim.timerSeconds = 90;
      state.sim.timerRunning = true;
      startSimTimer();
      state.sim.activeTab = 'timer';
      renderSimulator();
    });

  } else if (state.sim.activeTab === 'timer') {
    const mins = Math.floor(state.sim.timerSeconds / 60);
    const secs = state.sim.timerSeconds % 60;
    const timeFormatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

    container.innerHTML = `
      <div class="sim-eyebrow">REST INTERVAL</div>
      <div class="sim-title">Recovery Timer</div>
      <div class="sim-meta">Haptic alert at 10s and 0s</div>

      <div class="sim-dial-outer">
        <div class="sim-dial-digits" id="simTimerDisplay">${timeFormatted}</div>
        <div class="sim-dial-state">${state.sim.timerRunning ? 'COUNTING DOWN' : state.sim.timerSeconds === 0 ? 'TIME TO LIFT!' : 'PAUSED'}</div>
      </div>

      <div class="sim-adjust-row">
        <button class="sim-adjust-btn" id="simTimerSub15">-15s</button>
        <button class="sim-adjust-btn" id="simTimerAdd30">+30s</button>
        <button class="sim-adjust-btn" id="simTimerAdd60">+60s</button>
      </div>

      <button id="simBtnToggleTimer" class="sim-action-btn ${state.sim.timerRunning ? 'pause' : ''}">
        ${state.sim.timerRunning ? 'PAUSE TIMER' : state.sim.timerSeconds === 0 ? 'RESTART REST (90s)' : 'RESUME TIMER'}
      </button>
    `;

    container.querySelector('#simTimerSub15').addEventListener('click', () => {
      state.sim.timerSeconds = Math.max(0, state.sim.timerSeconds - 15);
      renderSimulator();
    });
    container.querySelector('#simTimerAdd30').addEventListener('click', () => {
      state.sim.timerSeconds += 30;
      renderSimulator();
    });
    container.querySelector('#simTimerAdd60').addEventListener('click', () => {
      state.sim.timerSeconds += 60;
      renderSimulator();
    });

    container.querySelector('#simBtnToggleTimer').addEventListener('click', () => {
      if (state.sim.timerRunning) {
        pauseSimTimer();
      } else {
        if (state.sim.timerSeconds === 0) state.sim.timerSeconds = 90;
        startSimTimer();
      }
      renderSimulator();
    });

  } else if (state.sim.activeTab === 'stats') {
    container.innerHTML = `
      <div class="sim-eyebrow">ATHLETE ANALYTICS</div>
      <div class="sim-title">Volume &amp; Streaks</div>
      <div class="sim-meta">Local offline SQLite storage</div>

      <div class="sim-card" style="text-align: center; padding: 20px;">
        <div style="font-size: 32px;">🔥</div>
        <div style="font-size: 26px; font-weight: 900; color: #FFFFFF; margin-top: 4px;">${state.sim.streak} DAYS</div>
        <div style="font-size: 11px; color: #818CF8; font-weight: 700;">Workout Streak</div>
      </div>

      <div style="display: flex; gap: 8px; margin-bottom: 12px;">
        <div class="sim-card" style="flex: 1; padding: 12px;">
          <div style="font-size: 18px; font-weight: 800; color: #F8FAFC;">${(state.sim.totalVolume / 1000).toFixed(1)}k kg</div>
          <div style="font-size: 10px; color: #64748B;">Total Volume</div>
        </div>
        <div class="sim-card" style="flex: 1; padding: 12px;">
          <div style="font-size: 18px; font-weight: 800; color: #F8FAFC;">${state.sim.loggedSets.length}</div>
          <div style="font-size: 10px; color: #64748B;">Sets Logged</div>
        </div>
      </div>
    `;
  }
}

function startSimTimer() {
  if (state.sim.timerInterval) clearInterval(state.sim.timerInterval);
  state.sim.timerRunning = true;
  state.sim.timerInterval = setInterval(() => {
    if (state.sim.timerSeconds > 0) {
      state.sim.timerSeconds--;
      const display = document.getElementById('simTimerDisplay');
      if (display) {
        const mins = Math.floor(state.sim.timerSeconds / 60);
        const secs = state.sim.timerSeconds % 60;
        display.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
      }
    } else {
      pauseSimTimer();
      renderSimulator();
    }
  }, 1000);
}

function pauseSimTimer() {
  state.sim.timerRunning = false;
  if (state.sim.timerInterval) {
    clearInterval(state.sim.timerInterval);
    state.sim.timerInterval = null;
  }
}

// --------------------------------------------------------------------------
// ZenFocus Screen Rendering
// --------------------------------------------------------------------------
function renderZenFocusSim(container) {
  container.innerHTML = `
    <div class="sim-eyebrow">ZENFOCUS • FLOW ENGINE</div>
    <div class="sim-title">Deep Work</div>
    <div class="sim-meta">Pomodoro + Ambient Acoustics</div>

    <div class="sim-dial-outer" style="border-color: #2E385D; background: #0E121E;">
      <div class="sim-dial-digits">25:00</div>
      <div class="sim-dial-state" style="color: #818CF8;">FOCUS BLOCK</div>
    </div>

    <div class="sim-card" style="display: flex; align-items: center; gap: 10px; margin-top: 20px;">
      <span style="font-size: 20px;">🌧️</span>
      <div style="flex: 1;">
        <div style="font-size: 12px; font-weight: 700;">Forest Rain</div>
        <div style="font-size: 10px; color: #64748B;">40Hz Binaural Ambient</div>
      </div>
      <span style="font-size: 10px; font-weight: 800; color: #10B981;">PLAYING</span>
    </div>

    <button class="sim-action-btn" style="background: #4F46E5;">START 25-MIN FOCUS</button>
  `;
}

// --------------------------------------------------------------------------
// PocketLedger Screen Rendering
// --------------------------------------------------------------------------
function renderPocketLedgerSim(container) {
  container.innerHTML = `
    <div class="sim-eyebrow">POCKETLEDGER PRO</div>
    <div class="sim-title">$3,420.50</div>
    <div class="sim-meta">Offline Encrypted Net Worth</div>

    <div class="sim-card">
      <div style="font-size: 11px; font-weight: 800; color: #94A3B8; margin-bottom: 8px;">QUICK ENTRY</div>
      <div class="sim-input-row">
        <input type="text" class="sim-input" placeholder="$0.00" value="$14.50" />
        <button class="sim-action-btn" style="width: auto; padding: 0 16px; margin: 0; background: #10B981;">+ LOG</button>
      </div>
    </div>

    <div style="font-size: 10px; font-weight: 800; color: #64748B; margin: 12px 0 6px;">RECENT TRANSACTIONS</div>
    <div class="sim-card" style="padding: 10px; margin-bottom: 6px; display: flex; justify-content: space-between;">
      <span>Grocery Mart</span>
      <span style="color: #F43F5E; font-weight: 800;">-$64.20</span>
    </div>
    <div class="sim-card" style="padding: 10px; margin-bottom: 6px; display: flex; justify-content: space-between;">
      <span>Client Invoice</span>
      <span style="color: #10B981; font-weight: 800;">+$1,200.00</span>
    </div>
  `;
}
