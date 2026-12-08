# CampusCharge

**Smarter Charging. Greener Campuses.**

An AC-first campus EV charging infrastructure planner and deterministic slot allocation prototype built for educational institutions.

- **Chosen Vertical:** **Campus** — Electric Vehicle Infrastructure, Sustainability, and Intelligent Campus Management.
- **Live Application URL:** **<https://campuscharge.netlify.app>**
- **GitHub Repository:** <https://github.com/andhaledeep51-boop/CampusCharge> (`main` branch)

> **Prototype & Hardware Disclosure:** CampusCharge is a browser-local planning and simulation prototype using `localStorage` persistence and simulated charging bays (`Bay S1–S3`, `Bay C1`). It is **not** connected to physical EV chargers, utility meters, or a shared production database.

---

## 1. Real-World Problem Statement

Students, faculty, and staff across Indian college campuses increasingly commute on electric scooters (such as Ather 450X, Ola S1 Pro, TVS iQube, and Bajaj Chetak), electric motorcycles, and electric cars. However, most institutions have zero dedicated EV charging bays. This creates three operational gaps:

1. **Commuter Range Anxiety:** Two-wheeler riders arriving with low state of charge risk being stranded without sufficient range for their evening return trip.
2. **Lack of Sizing & Budget Clarity:** Estates and administration teams lack demand data to determine how many AC charging points to install, what electrical cabling and feeder headroom are needed, and what monthly electricity costs to expect.
3. **Inequitable First-Come Queues:** Unmanaged first-come plugs allow long-stay vehicles to occupy bays while urgent commuters with short stay windows miss out, or concurrent charging strains campus feeders.

---

## 2. Target Audience and Personas

- **Student & Staff EV Commuters:** Need a simple, privacy-safe way to request a charging slot, view realistic charging time based on their vehicle's onboard charger limit, see electricity cost in INR, and receive clear alternatives if a window is tight.
- **Campus Administrators & Estates Managers:** Need visibility into commuter charging demand, vehicle distribution, peak electrical load vs. campus feeder limits, separated installation/electrical/maintenance budgets, and phased expansion triggers.
- **Campus Sustainability Officers:** Need transparent, assumption-driven estimates of annual electricity consumption, grid emissions, rooftop solar PV offsets, and equivalent-distance petrol comparisons without misleading zero-emission claims.

---

## 3. Proposed Solution & Main Features

CampusCharge connects commuter charging demand with practical AC-first campus infrastructure planning in one unified web application:

- **Overview Bento Dashboard:** Combines the hero overview (`Smarter Charging. Greener Campuses.`) and 3-step operational explainer with a compact green-tech bento grid displaying live daily energy demand (forest-green wave card), INR monthly electricity expenditure with mini trend bars, circular animated `BatteryRing` gauge across scheduled slots, interactive hourly charging demand bar chart, horizontal bay utilization bars, pilot capex/headroom status, and sustainability snapshot—paired with direct actions to **Request Charging** or **Explore Infrastructure Planning**.
- **Guided 3-Step Student Charging Portal:**
  - *Step 1: Select Vehicle* — One-click presets with inline EV vector illustrations for common Indian EVs (Ather 450X, Ola S1 Pro, TVS iQube, Revolt RV400, Tata Nexon.ev, Tata Tiago.ev) plus collapsible *Advanced Settings* for battery capacity, vehicle onboard charge limit (`kW`), and charger compatibility.
  - *Step 2: Charging Requirements* — Non-personal vehicle tag, current battery %, remaining range, return trip distance, and arrival/departure times with full validation.
  - *Step 3: Review & Request Slot* — Live effective charging power (`min(charger, vehicle limit)`), required grid energy (`kWh`), estimated duration, INR cost, urgency score, animated circular `BatteryRing` target preview, assigned slot view, and request cancellation.
- **Administration Dashboard:** Displays count-up KPIs, active charging requests, simulated charging points with online/offline toggles and bay utilization progress bars, scheduled kW load vs. capacity limits, estimated electricity expenditure, demand by vehicle type, and queue management (`Complete` / `Cancel`).
- **Smart Infrastructure Planner (Primary Feature):**
  - Calibrated for a small Indian college pilot (`25` scooters, `3` cars, `25%` daily scooter charge @ `1.5 kWh`, car charge once every `12` operating days @ `20 kWh`, `26` operating days/month, `₹8.50/kWh`).
  - Recommends an AC-first pilot of `3 × 3.3 kW` scooter points + `1` optional `7.4 kW` AC car wallbox (no expensive DC fast chargers by default).
  - Includes **Small**, **Medium**, and **Large Campus** presets, separated costs (Core Installation, Optional Infrastructure, Monthly Electricity, Annual Maintenance), `90%` charging efficiency, `20%` safety headroom bar, 5-year expansion projection chart, 3-phase expansion plan, sensitivity scenarios, and progressive disclosure.
- **Deterministic Allocation Engine:**
  - Interactive **Visual Charging Bay Timeline** across campus operating hours.
  - Rule-based priority scheduler balancing urgency, anti-starvation wait fairness, tight-deadline slack, compatibility, non-overlapping bay reservations, and simultaneous capacity limits—with plain-English explanations and alternatives for unfulfillable requests.
- **Sustainability & Grid Impact Dashboard:**
  - Estimates annual kWh, grid emissions, equivalent annual travel distance (`km`), CO₂ avoided vs. petrol vehicles, and fuel savings under configurable grid intensity (`0.71 kg CO₂/kWh` default) and solar PV offsets, with multi-scenario Recharts comparisons.
- **Visual Design, Motion & Accessibility:**
  - Dual green-tech themes: soft mint off-white light mode (`#F2F6F4`) and charcoal-black dark mode (`#090D0C`) with forest green (`#064E3B` / `#065F46`), emerald (`#00B875` / `#10B981`), and mint (`#6EE7B7`) accents.
  - Selective glassmorphic surfaces (`backdrop-filter: blur(12px)`), subtle hover lift, staggered card entrances, count-up KPIs (`useCountUp`), SVG circular `stroke-dasharray` battery rings with pulsing lightning indicator, glowing active bay dots, interactive tooltips, and inline scooter/car/station SVG vectors built with zero external animation dependencies.
  - Full `prefers-reduced-motion` accessibility support, keyboard-scrollable timelines, `Auto / Light / Dark` theme switcher, and native `<dialog>` confirmation modal for **Reset Demo Data**.

---

## 4. Architecture & Module Structure

CampusCharge separates UI components, state orchestration, pure calculation services, deterministic scheduling, validation, types, and persistence so a shared database backend (such as Supabase) can replace `localStorage` without modifying business logic or UI views.

```text
CampusCharge/
├── index.html                           # CSP-safe color-scheme bootstrap & metadata
├── netlify.toml                         # Build settings, security headers (CSP/HSTS-ready) & SPA rewrite
├── package.json                         # Scripts & lightweight dependencies
├── tsconfig.json                        # Strict TypeScript (noUncheckedIndexedAccess, noImplicitReturns)
├── public/
│   └── theme-init.js                    # External synchronous light/dark FOUC prevention script
├── README.md                            # Complete project, traceability & compliance documentation
├── JUDGES_GUIDE.md                      # 5-minute demo script & 32 judge Q&As
└── src/
    ├── types/
    │   └── campusCharge.ts              # Strongly typed domain models & interfaces
    ├── data/
    │   └── presets.ts                   # Vehicle presets, charger specs, campus presets & demo seeds
    ├── services/
    │   ├── timeUtils.ts                 # Finite/range guards, label sanitization, HH:MM & INR helpers
    │   ├── validation.ts                # Input boundary & compatibility validation
    │   ├── energyCalculator.ts          # Effective power, kWh, duration, INR cost & urgency
    │   ├── infrastructurePlanner.ts     # Bay sizing, separated budgets, headroom & expansion phases
    │   ├── allocationEngine.ts          # Deterministic 5-min slot scheduler & diagnostics
    │   ├── sustainabilityCalculator.ts  # Equivalent-km grid vs. petrol emissions & savings
    │   └── storageService.ts            # Schema-validated StorageRepository + prototype-pollution guards
    ├── context/
    │   └── CampusChargeContext.tsx      # Memoized reactive state syncing requests, slots & theme
    ├── index.css                        # Light/dark glassmorphism tokens, bento gradients & reduced-motion CSS
    ├── components/
    │   ├── ErrorBoundary.tsx            # Resilient UI recovery boundary
    │   ├── Layout.tsx                   # Glassmorphic sidebar, mobile drawer, theme & reset controls
    │   ├── ConfirmDialog.tsx            # Native <dialog> confirmation modal
    │   ├── StatusBadges.tsx             # Accessible status, urgency, vehicle & charger badges
    │   └── Visuals.tsx                  # Animated BatteryRing, count-up hooks, wave/bar SVGs & chart theme
    ├── pages/
    │   ├── LandingPage.tsx              # Bento-grid overview dashboard & 3-step platform walkthrough
    │   ├── StudentDashboard.tsx         # Guided 3-step booking & slot tracking
    │   ├── AdminDashboard.tsx           # Operational metrics, bay toggles & queue management
    │   ├── AllocationEnginePage.tsx     # Visual bay timeline, load chart & decision explanations
    │   ├── InfrastructurePlannerPage.tsx# Presets, separated budgets & progressive disclosure
    │   └── SustainabilityPage.tsx       # Emissions, fuel savings & solar integration scenarios
    └── test/
        ├── setup.ts
        ├── calculatorsAndValidation.test.ts
        ├── allocationEngine.test.ts
        ├── sustainabilityCalculator.test.ts
        ├── storageAndSecurity.test.ts
        └── appWorkflow.test.tsx
```

---

## 5. Intelligent Decision-Making Logic & Formulas

### Deterministic Scheduling Algorithm (`src/services/allocationEngine.ts`)

CampusCharge uses a **deterministic, rule-based** scheduling algorithm (not machine learning or AI):

1. **Priority Scoring:**
   `Priority = Urgency (0–100) + Wait Fairness Bonus (min(35, floor(waitMin / 10) × 5)) + Tight-Slack Bonus (10 if 0 ≤ slack ≤ 45 min)`
   - *Urgency (0–100)* combines return-trip range deficit (`0–40`), low state-of-charge (`0–30`), and stay-window deadline pressure (`0–30`).
   - *Wait Fairness* prevents lower-urgency requests from starving indefinitely.
2. **Deterministic Sorting:** Active requests sort by `Priority` descending, then `waitingMinutes` descending, then `departureTime` ascending, then `requestCode` ascending.
3. **Compatibility & Vehicle Power Caps:** Filters active bays by `supportedVehicles` (e.g., e-scooters are never assigned to 22 kW DC fast bays) and caps power draw at `min(charger.powerKw, request.maxVehicleChargeKw)`.
4. **5-Minute Interval Search:** Scans 5-minute buckets (`Float64Array(288)`) inside `[max(opStart, arrival), min(opEnd, departure)]` to pick the earliest slot with zero bay overlap and total concurrent campus draw `≤ availableCapacityKw`.
5. **Bottleneck Diagnostics:** Unfulfillable requests report the exact cause (stay shorter than minimum charge time, feeder capacity saturated, or bay contention) and compute a concrete alternative (extending departure by `N` minutes or accepting a partial top-up).

### Core Planning Formulas (`src/services/infrastructurePlanner.ts` & `energyCalculator.ts`)

- **Daily Sessions:** `(Scooters × Daily Charge %) + (Cars ÷ Car Charge Interval Days)`
  - *Small Campus Pilot:* `(25 × 0.25) + (3 ÷ 12) = 6.25 + 0.25 = 6.50 sessions/day`
- **Daily Grid Electricity (kWh):** `((Scooter Sessions × 1.5 kWh) + (Car Sessions × 20 kWh)) ÷ Efficiency (0.90)`
  - *Small Campus Pilot:* `(9.375 + 5.0) ÷ 0.90 ≈ 15.98 kWh/day` (`415.5 kWh/month` across `26` operating days)
- **Effective Charging Power:** `min(Charger Power kW, Vehicle Onboard Limit kW)`
- **Safe Electrical Capacity (kW):** `Available Capacity (kW) × (1 − Safety Headroom %)` (`25 kW × 0.80 = 20.0 kW` safe limit)
- **Separated Expenditures (INR):**
  - *Core Installation:* Scooter AC Hardware (`3 × ₹18,000 = ₹54,000`) + Electrical Work (`₹35,000` base + `4 × ₹6,500 = ₹61,000`) = `₹1,15,000`
  - *Optional Infrastructure:* `1 × 7.4 kW` AC Car Wallbox (`₹55,000`) → Total Pilot Capex = `₹1,70,000`
  - *Monthly Electricity Opex:* `415.5 kWh × ₹8.50/kWh ≈ ₹3,532/month`
  - *Annual Maintenance:* `4 × ₹2,500/point/yr = ₹10,000/year` (`~₹833/month`)

---

## 6. Technology Stack

- **Frontend:** React 19 (`react` `19.3.1`), TypeScript (`7.0.2`), Vite 8 (`8.4.1`)
- **Styling & Visual Motion:** Tailwind CSS v4 (`@tailwindcss/vite`) with `light-dark()` CSS variables, selective glassmorphism (`backdrop-filter: blur(12px)`), CSS keyframes (`prefers-reduced-motion` aware), and lightweight inline SVG visuals (`src/components/Visuals.tsx` — zero external animation/3D libraries)
- **Charts & Icons:** Recharts (`3.11.3`), Lucide React (`1.88.0`)
- **Testing:** Vitest (`5.1.2`), React Testing Library (`16.3.3`), `@testing-library/jest-dom`, `jsdom`
- **Persistence (MVP):** Browser `localStorage` via `StorageRepository` (`src/services/storageService.ts`)

---

## 7. Usage & Live Walkthrough

1. Open **<https://campuscharge.netlify.app>** (or run locally via `npm run dev`).
2. Start on **Overview**, then click **Request Charging** to test the 3-step student flow (try selecting *Ola S1 Pro* to observe the `0.75 kW` vehicle power cap).
3. Open **Admin Dashboard** to inspect the newly added request, hourly load chart, and simulated bay Online/Offline toggles.
4. Open **Allocation Engine** to inspect the **Visual Charging Bay Timeline** and test **Simulate +15m Queue Wait** for anti-starvation fairness.
5. Open **Infrastructure Planner** to switch between *Small*, *Medium*, and *Large Campus* presets or adjust tariff, efficiency, and headroom assumptions.
6. Open **Sustainability** to inspect equivalent annual travel distance (`km/yr`), grid emissions, and rooftop solar offsets.
7. Use **Reset Demo Data** in the sidebar/drawer to restore initial sample data cleanly (see [JUDGES_GUIDE.md](JUDGES_GUIDE.md) for a full 5-minute demo script and 32 judge Q&As).

---

## 8. Installation, Running & Testing Instructions

### Prerequisites

- Node.js LTS (verified with `v26.14.0`)
- npm (verified with `11.21.3`)
- Git

### Local Setup

```bash
git clone https://github.com/andhaledeep51-boop/CampusCharge.git
cd CampusCharge
npm install
npm run dev
```

### Automated Tests & Production Build

```bash
npm test
npm run build
npm run preview
```

- **Observed Test Results (`vitest run`):** `5` test files passed, **`30 passed (30)`** covering energy/urgency & vehicle power limits, Small/Medium/Large planner sizing & separated costs, empty/boundary/NaN/Infinity input validation (`parseNumberInput`), allocation priority/tie-breaking/wait-fairness cap/compatibility/non-overlap/capacity ceilings, sustainability solar & zero-division boundaries, `localStorage` schema hardening (prototype-pollution keys, slot timestamp validation, duplicate ID deduplication, `CC-*` code bounding), and end-to-end UI workflows.
- **Observed Production Build & Typecheck (`tsc --noEmit && vite build`):** Passed cleanly with strict compiler flags (`strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noImplicitOverride`, `allowUnreachableCode: false`), outputting optimized assets to `dist/` (gitignored).
- **Security, Accessibility & Compliance Checks:** `npm audit --omit=dev` (and full `npm audit`) reported `0` known vulnerabilities; strict Netlify security headers configured in [`netlify.toml`](netlify.toml) (`Content-Security-Policy` with `script-src 'self'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`); WCAG AA text contrast tokens, `:focus-visible` rings, single-`<h1>` landmarks, `role="region"` chart descriptions, and [ErrorBoundary.tsx](src/components/ErrorBoundary.tsx) verified across desktop and mobile (`390x844`) Light/Dark themes with zero console errors; single public `main` branch and repository footprint `< 1 MB`.

---

## 9. Assumptions and Known Limitations

- **Unverified Fleet Estimates:** Default fleet counts (`25` scooters, `3` cars) are treated as user-provided planning estimates until verified by an institutional campus survey.
- **Browser-Local Storage (`localStorage`):** All requests, bay states, and planner configurations persist locally in your browser under `campuscharge_v2_*` keys and are not shared across different devices or users. Note that `localStorage` provides browser-local convenience rather than server-side authentication or multi-tenant security.
- **Simulated Charging Infrastructure:** Bay statuses (`Bay S1–S3`, `Bay C1`) and slot assignments are software simulations; no physical EV chargers, OCPP endpoints, or utility smart meters are connected.
- **Preliminary Cost & Electrical Estimates:** Hardware, electrical work, and maintenance figures are preliminary planning estimates—not vendor quotations—and electrical headroom checks do **not** certify site safety without an on-site inspection by a licensed electrical engineer.
- **Non-Zero EV Lifecycle Emissions:** EV charging is **not** zero-emission; regional grid electricity generation (`0.71 kg CO₂/kWh` default baseline) and battery manufacturing carry upstream emissions. Operational comparisons evaluate equivalent travel distances excluding battery manufacturing and end-of-life stages.

---

## 10. Future Scope

1. **Shared Multi-User Database:** Implement `SupabaseRepository` behind the existing `StorageRepository` interface for real-time student/admin synchronization and institutional reporting.
2. **Verified Campus Survey Import:** Ingest verified student/faculty EV registrations to replace initial fleet assumptions.
3. **OCPP 1.6 / 2.0.1 Integration:** Connect real 3.3 kW and 7.4 kW AC charging points for live meter telemetry and fault alerts.
4. **Solar & Time-of-Day Optimization:** Align slot schedules dynamically with campus rooftop solar PV generation curves and utility time-of-day tariffs.

---

## 11. Deployment Configuration & Live Application URL

- **Live Public Website (Netlify Free Plan):** **<https://campuscharge.netlify.app>**
- **Netlify Configuration ([`netlify.toml`](netlify.toml)):**

```toml
[build]
  command = "npm run build"
  publish = "dist"

[[headers]]
  for = "/*"
  [headers.values]
    Content-Security-Policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests"
    X-Frame-Options = "DENY"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    Cross-Origin-Opener-Policy = "same-origin"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

- **Build Settings:** Production branch `main`, build command `npm run build`, publish directory `dist`.

---

## 12. Requirement Traceability Matrix

| Requirement | Implementation | Source Location | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **Landing & Prototype Overview** | Bento overview showing EV problem, student/admin workflows, live campus metrics, CTAs, and simulation disclosure | [LandingPage.tsx](src/pages/LandingPage.tsx) | Tested in [appWorkflow.test.tsx](src/test/appWorkflow.test.tsx) + browser Light/Dark & mobile QA |
| **Student EV Demand & Slot Portal** | Guided 3-step flow supporting scooter/bike/car, vehicle onboard caps, energy/duration/cost, urgency explanation, status & cancel | [StudentDashboard.tsx](src/pages/StudentDashboard.tsx), [energyCalculator.ts](src/services/energyCalculator.ts) | Tested in [calculatorsAndValidation.test.ts](src/test/calculatorsAndValidation.test.ts) & [appWorkflow.test.tsx](src/test/appWorkflow.test.tsx) |
| **Administration Dashboard** | Total demand, vehicle distribution, pending/assigned queue, hourly load vs. ceiling chart, bay online/offline & management | [AdminDashboard.tsx](src/pages/AdminDashboard.tsx) | Verified in [appWorkflow.test.tsx](src/test/appWorkflow.test.tsx) + interactive browser QA |
| **Smart Infrastructure Planner** | Fleet count, charging %, dwell, hours, tariff (INR), power caps, headroom warnings, separated budgets, scenarios, 5-yr growth | [InfrastructurePlannerPage.tsx](src/pages/InfrastructurePlannerPage.tsx), [infrastructurePlanner.ts](src/services/infrastructurePlanner.ts) | Verified across Small/Medium/Large presets & capacity alerts in [calculatorsAndValidation.test.ts](src/test/calculatorsAndValidation.test.ts) |
| **Deterministic Allocation Engine** | Priority (`Urgency + Wait + Tight Slack`), deterministic tie-breaks (`wait -> departure -> code`), compatibility, capacity & non-overlap | [allocationEngine.ts](src/services/allocationEngine.ts), [AllocationEnginePage.tsx](src/pages/AllocationEnginePage.tsx) | Verified in [allocationEngine.test.ts](src/test/allocationEngine.test.ts) (`8` tests covering tie-breaks & fairness cap) |
| **Sustainability & Grid Impact** | Equivalent-km petrol baseline, configurable grid EF & solar offset, fuel savings, and non-zero lifecycle disclosure | [SustainabilityPage.tsx](src/pages/SustainabilityPage.tsx), [sustainabilityCalculator.ts](src/services/sustainabilityCalculator.ts) | Verified in [sustainabilityCalculator.test.ts](src/test/sustainabilityCalculator.test.ts) (`3` boundary tests) |
| **Input Validation, Persistence & Security** | Boundary/NaN/Infinity guards, schema-validated `localStorage` with prototype-pollution defense, reset modal, CSP & headers | [validation.ts](src/services/validation.ts), [storageService.ts](src/services/storageService.ts), [netlify.toml](netlify.toml) | Verified in [storageAndSecurity.test.ts](src/test/storageAndSecurity.test.ts), `npm audit` (`0` issues) & `tsc --noEmit` |
