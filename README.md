# CampusCharge

**Smarter Charging. Greener Campuses.**

An AC-first campus EV charging infrastructure planner and deterministic slot allocation prototype built for educational institutions.

> **Prototype Disclosure:** CampusCharge is a browser-local planning and simulation prototype (`localStorage`). It is not connected to live physical chargers, utility meters, or a shared production database.

---

## 1. Problem Statement

Students, faculty, and staff across Indian college campuses increasingly commute on electric scooters (such as Ather, Ola, TVS iQube, and Bajaj Chetak), electric motorcycles, and electric cars. However, most campuses have zero dedicated charging bays. As a result:

1. **Commuter Range Anxiety:** Two-wheeler riders arriving with low battery risk being stranded without enough range for their return trip.
2. **Lack of Sizing & Budget Clarity:** Estates and administration teams lack structured demand data to estimate how many AC charging points are needed, what electrical work and feeder capacity are required, and what monthly electricity costs will be.
3. **Inequitable First-Come Queues:** Without smart scheduling, long-stay vehicles occupy bays while urgent commuters with short campus windows miss out, or simultaneous charging risks tripping campus feeders.

---

## 2. Features

- **Overview Experience:** Clean product overview introducing the campus challenge, solution workflow, and live campus snapshot with direct CTAs to *Request Charging* and *Explore Infrastructure Planning*.
- **Guided 3-Step Student Charging Portal:**
  - *Step 1: Select Vehicle* — One-click presets for common Indian EVs (Ather 450X, Ola S1 Pro, TVS iQube, Revolt RV400, Tata Nexon.ev, Tata Tiago.ev) plus expandable *Advanced Settings* for battery capacity, vehicle onboard power acceptance limit (`kW`), and charger compatibility.
  - *Step 2: Charging Requirements* — Battery %, remaining range, return trip distance, and arrival/departure times with full input validation.
  - *Step 3: Review & Request Slot* — Live effective charging power (`min(charger, vehicle limit)`), required grid energy (`kWh`), estimated duration, INR cost, urgency score, and slot tracking with cancellation.
- **Administration Dashboard:** Prioritizes active requests, available simulated charging points (with online/offline toggles), scheduled kW load vs. capacity limit, estimated electricity expenditure, demand by vehicle type, and request management (`Complete` / `Cancel`).
- **Smart Infrastructure Planner:**
  - Calibrated for a small Indian college pilot (`25` scooters, `3` cars, `25%` daily scooter charge @ `1.5 kWh`, car charge once every `12` operating days @ `20 kWh`, `26` operating days/month, `₹8.50/kWh`).
  - Recommends an AC-first pilot of `3 × 3.3 kW` scooter points + `1` optional `7.4 kW` AC car wallbox (no expensive DC fast chargers by default).
  - Includes **Small**, **Medium**, and **Large Campus** presets, separated expenditure breakdowns (Core Installation, Optional Infrastructure, Electricity Opex, Annual Maintenance), `90%` charging efficiency, `20%` safety headroom, 3-phase expansion roadmap, sensitivity scenarios, and progressive disclosure for advanced inputs and formulas.
- **Deterministic Allocation Engine:**
  - Interactive **Visual Charging Bay Timeline** across campus hours.
  - Rule-based priority scheduler balancing urgency, anti-starvation wait bonus, tight-deadline slack, strict vehicle-charger compatibility, non-overlapping bay reservations, and simultaneous capacity ceilings—with concise explanations and alternatives for unfulfillable requests.
- **Sustainability & Grid Impact Dashboard:**
  - Computes annual kWh, grid charging emissions, equivalent annual travel distance (`km`), CO₂ avoided vs. petrol vehicles, and fuel savings under configurable grid intensity (`0.71 kg CO₂/kWh` default) and rooftop solar PV offsets, explicitly noting that EVs do not produce zero lifecycle emissions.
- **Accessibility & Theming:** Warm-stone light theme (`#F7F7F5`) and dark theme (`#101011`) with muted forest-green (`#245C46`) accents, `System / Light / Dark` switcher, keyboard-accessible tables, and native `<dialog>` confirmation modal for **Reset Demo Data**.

---

## 3. Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`) with `light-dark()` CSS tokens
- **Charts & Icons:** Recharts, Lucide React
- **Testing:** Vitest, React Testing Library, `@testing-library/jest-dom`, jsdom
- **Persistence (MVP):** Browser `localStorage` via modular `StorageRepository` (`src/services/storageService.ts`), designed for clean swap-in of a future backend such as Supabase.

---

## 4. Scheduling Algorithm Explanation

CampusCharge uses a **deterministic, rule-based** scheduling algorithm (`src/services/allocationEngine.ts`, not machine learning or AI):

1. **Priority Scoring:**
   `Priority = Urgency (0–100) + Wait Fairness Bonus (min(35, floor(waitMin / 10) × 5)) + Tight-Slack Bonus (10 if 0 ≤ slack ≤ 45 min)`
   - *Urgency (0–100)* combines return-trip range deficit (`0–40`), low state-of-charge (`0–30`), and stay-window deadline pressure (`0–30`).
   - *Wait Fairness* prevents lower-urgency requests from starving indefinitely.
2. **Deterministic Sorting:** Active requests sort by `Priority` descending, then `waitingMinutes` descending, then `departureTime` ascending, then `requestCode` ascending.
3. **Compatibility & Vehicle Power Caps:** Filters active bays by `supportedVehicles` (e.g., e-scooters never placed on 22 kW DC fast bays) and caps power draw at `min(charger.powerKw, request.maxVehicleChargeKw)`.
4. **5-Minute Interval Search:** Scans 5-minute buckets inside `[max(opStart, arrival), min(opEnd, departure)]` to find the earliest slot with zero bay overlap and total concurrent campus draw `≤ availableCapacityKw`.
5. **Bottleneck Diagnostics:** Unfulfillable requests report the exact cause (stay duration too short, feeder capacity saturated, or bay contention) and calculate a concrete alternative (such as extending departure by `N` minutes or accepting a partial top-up).

---

## 5. Calculation Formulas & Assumptions

- **Daily Sessions:** `(Scooters × Daily Charge %) + (Cars ÷ Car Charge Interval Days)`
  - *Small Campus Pilot:* `(25 × 0.25) + (3 ÷ 12) = 6.25 + 0.25 = 6.50 sessions/day`
- **Daily Grid Electricity (kWh):** `((Scooter Sessions × 1.5 kWh) + (Car Sessions × 20 kWh)) ÷ Efficiency (0.90)`
  - *Small Campus Pilot:* `(9.375 + 5.0) ÷ 0.90 ≈ 15.98 kWh/day` (`415.5 kWh/month` across `26` operating days)
- **Effective Charging Power (Student Portal):** `min(Charger Power kW, Vehicle Onboard Limit kW)`
- **Safe Electrical Capacity (kW):** `Available Capacity (kW) × (1 − Safety Headroom %)` (`25 kW × 0.80 = 20.0 kW` safe limit)
- **Separated Expenditures (INR):**
  - *Core Installation:* Scooter AC Hardware (`3 × ₹18,000 = ₹54,000`) + Electrical Work (`₹35,000` base + `4 × ₹6,500 = ₹61,000`) = `₹1,15,000`
  - *Optional Infrastructure:* `1 × 7.4 kW` AC Car Wallbox (`₹55,000`) → Total Pilot Capex = `₹1,70,000`
  - *Monthly Electricity Opex:* `415.5 kWh × ₹8.50/kWh ≈ ₹3,532/month`
  - *Annual Maintenance:* `4 × ₹2,500/point/yr = ₹10,000/year` (`~₹833/month`)

---

## 6. Installation & Execution

```bash
git clone <repository-url>
cd CampusCharge
npm install
npm run dev
```

### Testing & Production Build

```bash
npm test
npm run build
npm run preview
```

- **Automated Test Results (`vitest run`):** `4` test files passed, **`18 passed (18)`** in `4.97s`.
- **Production Build (`tsc --noEmit && vite build`):** Passed cleanly in `1.12s`, outputting to `dist/`.

---

## 7. Known Limitations

- **Unverified Baseline Estimates:** Fleet counts (`25` scooters, `3` cars) are user-provided planning estimates until confirmed by a campus commuter survey.
- **Browser-Local Storage:** Requests, bay states, and planner configurations persist in `localStorage` on one browser and are not synchronized across multiple users.
- **No Live Hardware Telemetry:** Bay online/offline states and slot assignments are simulated without OCPP charger communication or utility smart meters.
- **Preliminary Cost & Electrical Models:** Cost breakdowns are planning estimates (not vendor quotations), and electrical headroom checks do not certify site safety without an on-site inspection by a licensed electrical engineer.
- **Operational Emissions Scope:** Sustainability estimates cover operational grid vs. petrol tailpipe comparisons over equivalent travel distances, excluding battery manufacturing and end-of-life emissions.

---

## 8. Future Roadmap

1. **Shared Database Backend:** Swap `LocalStorageRepository` for a `SupabaseRepository` implementing the existing `StorageRepository` interface for multi-user student/admin sync.
2. **Campus Survey Verification:** Import verified commuter vehicle registrations to replace initial fleet assumptions.
3. **OCPP Smart Charger Integration:** Connect real 3.3 kW / 7.4 kW AC EVSE hardware for live session metering and fault alerts.
4. **Solar & Time-of-Day Optimization:** Align scheduled slots with campus rooftop solar generation curves and dynamic utility tariffs.

---

## 9. Netlify Deployment Configuration

[`netlify.toml`](netlify.toml) is configured for instant Netlify deployment:

```toml
[build]
  command = "npm run build"
  publish = "dist"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

Deploy by connecting the GitHub `main` branch in Netlify (`Build command: npm run build`, `Publish directory: dist`), or drag-and-drop the generated `dist/` folder for manual preview.
