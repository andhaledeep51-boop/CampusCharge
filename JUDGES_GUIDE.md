# CampusCharge — Judges' Demonstration & Technical Guide

## 1. Concise Project Introduction

**CampusCharge** (*Smarter Charging. Greener Campuses.*) is a campus EV charging infrastructure planner and deterministic slot allocation prototype. Designed around a realistic small Indian college baseline (~25 electric scooters, ~3 electric cars, zero existing dedicated bays), it helps college administrators size affordable AC-first charging pilots (`3 × 3.3 kW` scooter points + `1` optional `7.4 kW` car wallbox), separate installation/electrical/operating/maintenance budgets in INR, enforce electrical safety headroom, and allocate non-overlapping charging slots fairly without expensive hardware or unnecessary AI buzzwords.

---

## 2. Five-Minute Live Demonstration Sequence

Run locally (`npm run preview` → `http://localhost:4173/`) on a single laptop with zero external APIs:

1. **Minute 0:00–0:45 — Overview (`LandingPage`):**
   - Point out the clean monochrome interface, transparent *Simulation Prototype* notice, and live Campus Metrics (`25 Scooters · 3 Cars`, `3S + 1C` pilot bays, `15.98 kWh/day`, `₹1,70,000` pilot capex).
   - Click **Request Charging** (primary CTA).
2. **Minute 0:45–2:00 — Guided 3-Step Student Portal (`StudentDashboard`):**
   - **Step 1 (Select Vehicle):** Click **Ola S1 Pro (4.0 kWh)** and show how the vehicle's `0.75 kW` portable charger limit is honored instead of naively assuming `3.3 kW` full speed. Expand **Advanced Settings** briefly to show battery capacity, onboard charge acceptance, and charger compatibility checks.
   - **Step 2 (Requirements):** Enter a tag (e.g., `Demo Scooter #1`), set low battery (`20%`) and return distance (`32 km`), and click **Review & Request Slot**.
   - **Step 3 (Review & Request):** Highlight calculated `kWh`, duration (`min`), INR cost (`₹8.50/kWh`), urgency score + explanation, and click **Request Simulated Charging Slot**. Point out the immediate slot assignment below.
3. **Minute 2:00–2:45 — Administration Dashboard (`AdminDashboard`):**
   - Show the newly submitted student request appearing live in the **Charging Request Queue**, along with active requests, simulated bays (`Bay S1–S3`, `Bay C1`), `Scheduled Load` vs. `25 kW` limit, and demand by vehicle type.
   - Toggle one simulated bay **Offline** to demonstrate fault resilience and automatic rerouting/bottleneck detection, then restore it.
4. **Minute 2:45–3:30 — Deterministic Allocation Engine (`AllocationEnginePage`):**
   - Show the **Visual Charging Bay Timeline** confirming zero overlapping reservations across `Bay S1–S3` and `Bay C1`.
   - Click **Simulate +15m Queue Wait** to demonstrate anti-starvation fairness increasing priority scores for waiting requests.
   - Point to `CC-1046` (short 35-min stay) to show how unfulfillable requests explain the exact bottleneck and suggest a concrete departure extension or partial top-up.
5. **Minute 3:30–4:30 — Smart Infrastructure Planner (`InfrastructurePlannerPage`):**
   - Show **Small Campus (Pilot)** defaults (`25` scooters, `3` cars, `₹1,70,000` split into `₹1,15,000` core install + `₹55,000` optional car wallbox, `₹3,532/mo` electricity, `₹10,000/yr` maintenance, `14.7 / 20 kW` safe headroom).
   - Toggle **Medium Campus** (`100` scooters, `15` cars) to demonstrate scalability and the **Phased Expansion Plan**, then restore Small Campus defaults.
6. **Minute 4:30–5:00 — Sustainability & Reset (`SustainabilityPage` + `ConfirmDialog`):**
   - Show annual energy (`4,986 kWh/yr`), equivalent travel distance, CO₂ avoided vs. petrol, and the explicit notice that EVs do not produce zero lifecycle emissions.
   - Optionally demonstrate **Reset Demo Data** via the accessible native `<dialog>` confirmation modal.

---

## 3. Technical Architecture Explanation

CampusCharge follows a clean layered frontend architecture where pure calculation engines and storage repositories are isolated from React UI components:

- **`src/types/campusCharge.ts`**: Strict TypeScript domain contracts (`ChargingRequest`, `ChargerUnit`, `PlannerConfig`, `PlannerResult`, `AllocationResult`, `SustainabilityMetrics`).
- **`src/data/presets.ts`**: Vehicle category specs (`VEHICLE_SPECS`), Indian EV presets (`VEHICLE_MODEL_PRESETS`), charger specs (`CHARGER_SPECS`), pilot bays (`DEFAULT_CHARGER_UNITS`), Small/Medium/Large campus presets (`CAMPUS_PRESETS`), and realistic demo seeds (`SAMPLE_SEEDS`).
- **`src/services/`**:
  - `validation.ts`: Input boundary checks for student requests, planner parameters, and sustainability assumptions.
  - `energyCalculator.ts`: Energy requirement, effective charging power (`min(charger, vehicle)`), efficiency loss, INR cost, and urgency scoring (`0–100`).
  - `allocationEngine.ts`: Deterministic 5-minute slot allocator with compatibility, capacity ceiling, non-overlap, and fairness aging.
  - `infrastructurePlanner.ts`: AC-first sizing, separated core/optional/electricity/maintenance budgets, safety headroom warnings, 3-scenario sensitivity, 5-year growth, and 3-phase expansion.
  - `sustainabilityCalculator.ts`: Equivalent-distance EV vs. petrol emissions and fuel cost comparison under configurable grid intensity and solar offset.
  - `storageService.ts`: `StorageRepository` interface + `LocalStorageRepository` implementation for drop-in backend replacement (e.g., Supabase).
- **`src/context/CampusChargeContext.tsx`**: Single reactive store keeping student requests, bay allocations, planner outputs, sustainability metrics, and color-scheme preferences synchronized.

---

## 4. Scheduling Algorithm & Data Structures

- **Data Structures:**
  - `chargerBookings`: `Map<string, Array<{ startMin: number; endMin: number }>>` tracking per-bay interval reservations.
  - `gridLoadByBucket`: `Float64Array(288)` representing simultaneous campus electrical load (`kW`) across every 5-minute interval of the 24-hour day (`24 × 60 / 5 = 288` buckets).
  - `scoredRequests`: Deterministic priority-sorted array of active requests (`pending`, `scheduled`, `unfulfillable`).
- **Algorithm Steps:**
  1. Compute `priorityScore = urgencyScore + min(35, floor(waitingMinutes / 10) × 5) + tightSlackBonus`.
  2. Sort descending by `priorityScore`, breaking ties deterministically by `waitingMinutes` desc → `departureMin` asc → `requestCode` asc.
  3. Filter `chargers` where `isActive === true` and `supportedVehicles.includes(vehicleType)`, preferring `preferredChargerType` first.
  4. Calculate `effectiveDrawKw = min(charger.powerKw, maxVehicleChargeKw)` and `slotDurationMin = ceilTo5(max(15, ceil(energyRequiredKwh / effectiveDrawKw * 60)))`.
  5. Scan 5-minute candidate start times `t` inside `[windowStart, windowEnd - slotDurationMin]` checking:
     - Zero interval overlap (`t < iv.endMin && end > iv.startMin`)
     - Every 5-minute bucket obeys `gridLoadByBucket[b] + effectiveDrawKw <= availableCapacityKw`.
  6. Reserve earliest valid slot or classify `unfulfillable` with root cause (`duration`, `capacity`, or `contention`) and a quantitative alternative.

---

## 5. Important Formulas

1. **Daily Sessions:** `ScooterSessions = Scooters × (DailyPct / 100)`, `CarSessions = Cars / CarIntervalDays`
2. **Grid Energy per Request (kWh):** `BatteryEnergyNeeded / ChargingEfficiency` (default `0.90` for AC)
3. **Effective Power (kW):** `min(ChargerRatedKw, VehicleOnboardLimitKw)`
4. **Charging Duration (min):** `max(15, ceil((GridEnergyKwh / EffectivePowerKw) × 60))`
5. **Safe Feeder Capacity (kW):** `AvailableCapacityKw × (1 − SafetyHeadroomPct / 100)`
6. **Peak Connected Load (kW):** `(ScooterBays × ScooterKw + CarBays × CarKw + DcBays × 22) × 0.85`
7. **Core + Optional + Recurring Costs (INR):**
   - `CoreInstall = (ScooterBays × ScooterHwCost) + BaseElectrical + (TotalBays × PerPointElectrical)`
   - `OptionalInfra = (CarBays × CarHwCost) + (DcBays × 450000)`
   - `MonthlyElec = DailyGridKwh × OperatingDaysPerMonth × TariffInr`
   - `AnnualMaintenance = TotalBays × MaintenancePerPointInr`
8. **Effective Grid Intensity (kg CO₂/kWh):** `GridFactor × (1 − SolarOffsetPct / 100)`
9. **Equivalent Travel Distance (km/yr):** `(AnnualScooterGridKwh × eff × 32) + (AnnualCarGridKwh × eff × 7.5)`

---

## 6. Expected Judges' Questions & Accurate Answers (32 Q&As)

### Problem & Campus Realism
1. **Why focus on a small campus of ~25 scooters and ~3 cars instead of a huge EV hub?**
   Because most Indian colleges currently have 20–30 student/staff e-scooters and only 2–3 e-cars with zero dedicated chargers. Oversizing a commercial DC hub wastes lakhs of rupees; CampusCharge starts with a realistic pilot (`3 × 3.3 kW` scooter points + `1` optional `7.4 kW` car AC wallbox) and scales in phases.
2. **Why do you treat `25` scooters and `3` cars as "user-provided estimates" rather than "verified data"?**
   Unless an institution runs an actual commuter vehicle survey or gate-log audit, fleet numbers are estimates. The UI explicitly labels them as unverified user-provided inputs so administrators don't mistake initial assumptions for audited field data.
3. **Why not recommend a 22 kW or 50 kW DC fast charger by default?**
   With ~0.25 car charging sessions/day (`3` cars charging once every `12` operating days), a ₹4.5L+ DC fast charger would sit idle almost all month and strain a 25 kW feeder. A `₹55,000` 7.4 kW AC wallbox meets campus dwell times (3–8 hours) at a fraction of the cost.
4. **What if a campus has zero electric cars or doesn't want the car wallbox yet?**
   Unchecking *Include optional 7.4 kW AC car wallbox* removes the car bay and drops Optional Infrastructure from `₹55,000` to `₹0`, leaving a `₹1,08,500` 3-point scooter-only pilot (including electrical work).
5. **How does CampusCharge prove scalability beyond small colleges?**
   The Planner includes **Medium Campus** (`100` scooters, `15` cars, `60 kW`) and **Large Campus** (`240` scooters, `35` cars, `150 kW`) presets, a 5-year compounded growth chart, and a 3-phase expansion roadmap triggered by utilization (`>65%`, `>80%`) and fleet growth.

### Electrical & Physics Accuracy
6. **Why don't all electric scooters charge at the full 3.3 kW rating of a campus AC point?**
   Most Indian e-scooters use portable or onboard chargers rated around `0.65–1.5 kW` (e.g., Ola S1 Pro `0.75 kW`, TVS iQube `0.95 kW`, Ather 450X Duo `1.5 kW`). CampusCharge calculates `effectivePowerKw = min(charger.powerKw, vehicleLimitKw)` so duration estimates are realistic.
7. **How is charging efficiency handled?**
   AC charging involves rectifier and thermal losses (~10%). The model divides net battery kWh by efficiency (`90%` default, editable from `50%–100%`) so grid electricity bills and feeder load reflect actual metered draw.
8. **What is "Electrical Safety Headroom" and why separate it from raw capacity?**
   A campus feeder (e.g., `25 kW` spare headroom) shares upstream transformers with labs, lighting, and HVAC. Setting a `20%` safety headroom creates a `20.0 kW` safe operating ceiling and raises a warning before peak load hits raw transformer limits.
9. **Do your calculations certify that a campus electrical panel is safe to install chargers?**
   No. The planner explicitly states in both the UI and `README.md` that headroom calculations are preliminary planning estimates and do **not** replace an on-site load inspection, earthing test, and RCCB/MCB grading by a licensed electrical engineer.
10. **Why is installation cost separated into charger hardware, electrical work, optional infrastructure, and maintenance?**
    In college procurement, hardware quotes (EVSE boxes) are separate from site electrical work (earthing pit, RCCB, armoured cabling, sub-metering), optional faculty car bays, and annual maintenance (`₹2,500/point/yr` default). Separating them prevents hidden budget surprises.

### Student Experience & Validation
11. **Why redesign the Student Portal into 3 steps?**
    First-time student riders shouldn't have to know battery kWh or onboard kW limits upfront. Step 1 offers one-click Indian EV presets (Ather 450X, Ola S1 Pro, TVS iQube, Revolt RV400, Nexon.ev, Tiago.ev) while hiding technical capacity/compatibility controls inside *Advanced Settings*.
12. **What happens if a student selects an incompatible charger, such as DC Fast for an e-scooter?**
    `validateChargingRequest` rejects unsupported vehicle-charger combinations immediately with a clear message (`Electric Scooter does not support DC FAST charging`), and the Allocation Engine separately filters bays by `supportedVehicles`.
13. **What edge cases does form validation catch?**
    Empty labels, labels >40 chars, negative battery capacities or percentages, `currentBatteryPct >= 100`, negative ranges, zero/negative return distances, invalid `HH:MM` strings, `departureTime <= arrivalTime`, stay windows `< 15 min`, and out-of-range onboard power limits.
14. **Do students have to enter email addresses, phone numbers, or roll numbers?**
    No. CampusCharge intentionally avoids collecting unnecessary personal data—students only provide a non-personal vehicle nickname or tag (e.g., `Ather 450X · Mech`).

### Allocation Engine & Scheduling Logic
15. **Is the scheduling engine powered by AI or machine learning?**
    No—and we explicitly avoid calling it AI/ML. It is a **deterministic, rule-based** priority scheduler. Given the same inputs, it always produces the same schedule and a human-readable explanation for every decision.
16. **How do you prevent an urgent commuter from being blocked by someone who arrived earlier with 70% battery?**
    Urgency scores (`0–100`) weigh return-trip range deficit (`0–40 pts`), low battery SoC (`0–30 pts`), and tight departure slack (`0–30 pts`), plus `+10` tight-slack bonus when slack ≤ 45 min. So a commuter who cannot make their trip home outranks a casual top-up.
17. **How do you prevent low-urgency commuters from starving forever in a busy queue?**
    An anti-starvation wait bonus adds `+5` priority points for every `10` minutes waited (up to `+35` points). Judges can click **Simulate +15m Queue Wait** on the Allocation Engine page to watch waiting vehicles climb the queue in real time.
18. **How do you guarantee two vehicles are never booked on the same charger at the same time?**
    Before assigning `[startMin, endMin)` on a bay, the engine checks every existing reservation interval `iv` on that bay (`startMin < iv.endMin && endMin > iv.startMin`). Overlaps are strictly rejected and verified by automated tests.
19. **How does the engine enforce campus electrical capacity across overlapping sessions on different bays?**
    A `Float64Array(288)` tracks kW across every 5-minute bucket of the day. A slot is only accepted if adding `effectiveDrawKw` leaves every bucket in `[startMin, endMin)` at or below `availableCapacityKw`.
20. **What happens if a request cannot be fulfilled before the student's departure deadline?**
    Instead of silently failing, the engine classifies the request as `unfulfillable`, identifies the exact root cause (stay shorter than minimum charge time, feeder capacity saturated, or compatible bays occupied), and computes an actionable alternative (e.g., extend departure by `N` minutes or take a partial top-up).
21. **What happens if a student cancels a request or a charger bay goes offline?**
    The React context immediately re-runs `allocateChargingSlots()`. Cancelling a request frees its bay interval and kW buckets for waiting vehicles; toggling a bay offline in the Admin Dashboard reroutes affected vehicles to remaining compatible bays or flags capacity bottlenecks.

### Sustainability & Emissions Credibility
22. **Do you claim electric vehicles produce zero emissions?**
    No. Both the Sustainability Dashboard and `README.md` prominently state that EVs do **not** produce zero lifecycle emissions, because Indian grid electricity (`0.71 kg CO₂/kWh` default baseline) and battery manufacturing generate emissions.
23. **How do you ensure a fair comparison between EVs and petrol vehicles?**
    `calculateSustainabilityMetrics()` computes the exact annual electric travel distance (`annualElectricScooterKm` at `32 km/net kWh` + `annualElectricCarKm` at `7.5 km/net kWh`) and uses those identical distances to calculate both petrol tailpipe CO₂ and petrol fuel expenditure.
24. **How does rooftop solar affect the sustainability calculation?**
    `effectiveGridFactor = gridEmissionFactor × (1 − solarOffsetPct / 100)`. Raising campus solar offset from `20%` to `80%` reduces charging emissions proportionally and increases net CO₂ avoided.

### Architecture, Persistence, Testing & Deployment
25. **How does data persist without a backend database?**
    `LocalStorageRepository` persists requests, pilot bays, planner settings, sustainability config, and theme preference in browser `localStorage` under `campuscharge_v2_*` keys, with safe JSON fallback and a **Reset Demo Data** confirmation modal.
26. **How hard would it be to migrate CampusCharge to Supabase or PostgreSQL later?**
    All persistence goes through the `StorageRepository` interface (`src/services/storageService.ts`). Implementing a `SupabaseRepository` requires no changes to `energyCalculator`, `allocationEngine`, `infrastructurePlanner`, or UI components.
27. **How is the dark/light theme implemented without flash-of-unstyled-content (FOUC)?**
    An inline script in `index.html` reads `localStorage` before first paint and updates `<meta name="color-scheme">`, paired with CSS `light-dark()` custom properties (`#F7F7F5`/`#101011` surfaces and `#245C46` forest-green accent) and `data-resolved-theme` syncing.
28. **What happens if external Google Fonts or internet access is unavailable during a hackathon demo?**
    All styling uses local CSS and a system font stack fallback (`"Inter", "Manrope", ui-sans-serif, system-ui, ...`), and all calculations run 100% client-side with zero external API calls.
29. **What automated tests verify the codebase?**
    Vitest runs 4 test suites (`18` tests total): energy/urgency & vehicle power limits, Small/Medium/Large planner sizing & cost separation, input validation edge cases, allocation compatibility/non-overlap/fairness/capacity ceilings, sustainability calculations, and an end-to-end Student→Admin→Planner→Reset React workflow test.
30. **How big is the repository, and does it meet hackathon compliance?**
    The repository contains `37` non-ignored source/config files totaling ~`413 KB` (well under the 10 MB cap), uses a single `main` branch, excludes `node_modules` and `dist` via `.gitignore`, and builds cleanly with `tsc --noEmit && vite build`.
31. **How is Netlify deployment configured?**
    `netlify.toml` sets `command = "npm run build"`, `publish = "dist"`, and a `/* -> /index.html (200)` redirect so SPA navigation works cleanly on Netlify.
32. **What is the most realistic next step for a college that wants to pilot this after the hackathon?**
    Run a 1-week Google Form / gate survey to verify actual EV counts, replace `LocalStorageRepository` with a shared Supabase database for live student bookings, and invite a licensed electrical contractor to inspect the target 2W shed feeder before procuring the 3 AC sockets.
