# 🏗️ Lunor App Studio: Architecture & Technical Specification

## 1. System Overview

**Lunor App Studio** is an architectural framework and developer platform designed to teach and accelerate mobile software engineering. Unlike traditional text-to-code generators, Lunor operates on a continuous feedback loop that structures development into six distinct cognitive phases:

```
[ User Input ]
      │
      ▼
┌──────────────┐      ┌─────────────────┐      ┌───────────────┐
│ 1. Prompt    │ ───► │ 2. Understand   │ ───► │ 3. Plan       │
│  Ideation &  │      │  PRD, Personas, │      │  Architecture,│
│  Parameters  │      │  Constraints    │      │  Schemas, Map │
└──────────────┘      └─────────────────┘      └───────────────┘
                                                       │
                                                       ▼
┌──────────────┐      ┌─────────────────┐      ┌───────────────┐
│ 6. Learn     │ ◄─── │ 5. Explain      │ ◄─── │ 4. Build      │
│  Quiz, XP,   │      │  Deep Dives,    │      │  Multi-File,  │
│  Challenges  │      │  Mobile Pitfalls│      │  Simulator    │
└──────────────┘      └─────────────────┘      └───────────────┘
```

---

## 2. Core Architectural Subsystems

### Subsystem A: The Cognitive Orchestrator (`backend/orchestrator.py`)
- **Intent**: Decomposes natural language prompts into structured engineering artifacts.
- **Components**:
  1. `execute_understand()`: Analyzes market context, user personas, functional requirements, and native hardware requirements (camera, accelerometer, taptic engine, secure store).
  2. `execute_plan()`: Synthesizes reactive state models, navigation topologies (tab stacks, modal presentations), and implementation roadmaps.
  3. `execute_build()`: Assembles multi-file React Native (Expo) codebases and compiles configuration parameters for the live virtual device simulator.
  4. `execute_explain()`: Generates line-by-line analyses of complex hooks, memory leaks, and background lifecycle nuances.
  5. `execute_learn()`: Formulates scenario-based quiz questions with instant feedback and interactive coding challenges.

### Subsystem B: AST Syntax & Mobile Safety Validator (`backend/ast_validator.py`)
- **Intent**: Prevents common runtime crashes and invalid mobile paradigms before code reaches execution.
- **Checks**:
  - Delimiter and bracket balance tracking.
  - Identification of illegal HTML web tags (e.g. `<div>`, `<span>`, `<p>`) and enforcement of React Native primitives (`<View>`, `<Text>`).
  - Import statement integrity for state hooks (`useState`, `useEffect`, `useReducer`).

### Subsystem C: Virtual Device Simulator Engine (`frontend/app.js`)
- **Intent**: Gives engineers immediate tactile feedback by simulating mobile interactions directly within the browser without requiring heavy Xcode or Android Studio emulators.
- **Features**:
  - Pixel-perfect iPhone 16 Pro mockup chassis with titanium bezel and Dynamic Island.
  - Real-time epoch-based timer engine simulating background interval execution.
  - Working set loggers, tab navigation switches, and state updates.

---

## 3. Data Flow & State Hydration

1. **Client Request**: Frontend triggers `POST /api/pipeline` with user prompt and target framework.
2. **Sequential Evaluation**:
   - `Understand` phase structures product constraints.
   - `Plan` phase derives typed schemas from constraints.
   - `Build` phase generates complete multi-file source code.
   - `AST Validator` certifies code correctness.
   - `Explain` & `Learn` phases assemble educational modules.
3. **Response Packaging**: Results are returned in a consolidated JSON payload.
4. **Simulator Initialization**: The virtual device hydrates its initial state and binds interactive event listeners.

---

## 4. Extensibility & Future Integrations

- **LLM Provider Agnostic**: Can be connected to OpenAI GPT-4o, Anthropic Claude 3.5 Sonnet, local Ollama models, or Modal GPU endpoints via environment variables.
- **Framework Expansion**: Modular architecture allows adding Flutter/Dart, Swift/SwiftUI, or Kotlin/Compose generators by implementing framework-specific build templates.
- **Live Device Mirroring**: Ready for Expo Snack or QR-code based live mobile preview integration on physical phones.
