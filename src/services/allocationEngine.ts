import { CHARGER_SPECS, VEHICLE_SPECS } from '../data/presets';
import type {
  AllocationDecision,
  AllocationResult,
  ChargerUnit,
  ChargerUtilizationSummary,
  ChargingRequest,
  HourlyLoadPoint,
} from '../types/campusCharge';
import { formatMinutesToTime, parseTimeToMinutes, roundTo } from './timeUtils';

const SLOT_STEP_MIN = 5;

function ceilToStep(minutes: number, step = SLOT_STEP_MIN): number {
  return Math.ceil(minutes / step) * step;
}

function floorToStep(minutes: number, step = SLOT_STEP_MIN): number {
  return Math.floor(minutes / step) * step;
}

interface Interval {
  startMin: number;
  endMin: number;
}

export interface AllocationOptions {
  requests: ChargingRequest[];
  chargers: ChargerUnit[];
  availableCapacityKw: number;
  operatingStartHour: number;
  operatingEndHour: number;
}

/**
 * Deterministic, explainable rule-based charging allocation engine.
 * Priority = Urgency Score (0-100) + Anti-Starvation Wait Bonus (up to +35) + Tight Slack Bonus (up to +10).
 * Guarantees:
 * - No overlapping reservations on any charger bay
 * - Strict vehicle-to-charger compatibility and vehicle onboard power limits
 * - Total simultaneous campus power draw <= availableCapacityKw
 * - Completion strictly on or before departure deadline and campus closing hour
 */
export function allocateChargingSlots(options: AllocationOptions): AllocationResult {
  const {
    requests,
    chargers,
    availableCapacityKw,
    operatingStartHour,
    operatingEndHour,
  } = options;

  const opStartMin = Math.max(0, operatingStartHour) * 60;
  const opEndMin = Math.max(opStartMin + 60, operatingEndHour * 60);
  const safeCapacityKw = Math.max(0, availableCapacityKw);
  const activeChargers = chargers.filter((c) => c.isActive);

  const chargerBookings = new Map<string, Interval[]>();
  const chargerEnergyDelivered = new Map<string, number>();
  for (const charger of chargers) {
    chargerBookings.set(charger.id, []);
    chargerEnergyDelivered.set(charger.id, 0);
  }

  const totalBuckets = Math.ceil((24 * 60) / SLOT_STEP_MIN);
  const gridLoadByBucket = new Float64Array(totalBuckets);

  const decisions: AllocationDecision[] = [];
  let waitBonusSum = 0;
  let activeEvaluationCount = 0;

  const terminalRequests = requests.filter(
    (r) => r.status === 'completed' || r.status === 'cancelled'
  );
  const activeRequests = requests.filter(
    (r) => r.status !== 'completed' && r.status !== 'cancelled'
  );

  const scoredRequests = activeRequests.map((req) => {
    const arrivalMin = parseTimeToMinutes(req.arrivalTime);
    const departureMin = parseTimeToMinutes(req.departureTime);
    const stayMin = Math.max(0, departureMin - arrivalMin);
    const slackMin = stayMin - req.calculated.estimatedDurationMin;

    const waitBonus = Math.min(35, Math.floor(Math.max(0, req.waitingMinutes) / 10) * 5);
    const tightSlackBonus = slackMin >= 0 && slackMin <= 45 ? 10 : 0;
    const priorityScore = roundTo(
      req.calculated.urgencyScore + waitBonus + tightSlackBonus,
      1
    );

    return {
      req,
      arrivalMin,
      departureMin,
      waitBonus,
      tightSlackBonus,
      priorityScore,
    };
  });

  scoredRequests.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    if (b.req.waitingMinutes !== a.req.waitingMinutes) {
      return b.req.waitingMinutes - a.req.waitingMinutes;
    }
    if (a.departureMin !== b.departureMin) return a.departureMin - b.departureMin;
    return a.req.requestCode.localeCompare(b.req.requestCode);
  });

  for (const item of scoredRequests) {
    const { req, arrivalMin, departureMin, waitBonus, tightSlackBonus, priorityScore } = item;
    activeEvaluationCount += 1;
    waitBonusSum += waitBonus;

    const vehicleSpec = VEHICLE_SPECS[req.vehicleType];
    const vehicleMaxChargeKw = req.maxVehicleChargeKw ?? vehicleSpec.maxVehicleChargeKw;
    const windowStart = ceilToStep(Math.max(opStartMin, arrivalMin));
    const windowEnd = floorToStep(Math.min(opEndMin, departureMin));

    const compatibleChargers = activeChargers
      .filter((c) => c.supportedVehicles.includes(req.vehicleType))
      .sort((a, b) => {
        const aPref = a.type === req.preferredChargerType ? 0 : 1;
        const bPref = b.type === req.preferredChargerType ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
        return b.powerKw - a.powerKw;
      });

    if (compatibleChargers.length === 0) {
      decisions.push({
        requestId: req.id,
        requestCode: req.requestCode,
        vehicleLabel: req.vehicleLabel,
        vehicleType: req.vehicleType,
        priorityScore,
        urgencyLevel: req.calculated.urgencyLevel,
        waitingMinutes: req.waitingMinutes,
        outcome: 'unfulfillable',
        estimatedEnergyKwh: req.calculated.energyRequiredKwh,
        explanation: `Unfulfillable: No active campus bay supports ${vehicleSpec.label} (${req.preferredChargerType.replace('_', ' ').toUpperCase()}).`,
        alternative:
          'Enable a compatible AC charging bay in the Administration Dashboard.',
      });
      continue;
    }

    if (safeCapacityKw <= 0) {
      decisions.push({
        requestId: req.id,
        requestCode: req.requestCode,
        vehicleLabel: req.vehicleLabel,
        vehicleType: req.vehicleType,
        priorityScore,
        urgencyLevel: req.calculated.urgencyLevel,
        waitingMinutes: req.waitingMinutes,
        outcome: 'unfulfillable',
        estimatedEnergyKwh: req.calculated.energyRequiredKwh,
        explanation:
          'Unfulfillable: Available campus electrical capacity is 0 kW.',
        alternative: 'Increase available electrical capacity in Infrastructure Planner.',
      });
      continue;
    }

    if (windowEnd - windowStart < 15) {
      decisions.push({
        requestId: req.id,
        requestCode: req.requestCode,
        vehicleLabel: req.vehicleLabel,
        vehicleType: req.vehicleType,
        priorityScore,
        urgencyLevel: req.calculated.urgencyLevel,
        waitingMinutes: req.waitingMinutes,
        outcome: 'unfulfillable',
        estimatedEnergyKwh: req.calculated.energyRequiredKwh,
        explanation: `Unfulfillable: Effective stay inside operating hours (${formatMinutesToTime(opStartMin)}–${formatMinutesToTime(opEndMin)}) is under 15 minutes.`,
        alternative: `Arrive within operating hours or extend departure beyond ${formatMinutesToTime(windowStart + 30)}.`,
      });
      continue;
    }

    let bestPlacement: {
      charger: ChargerUnit;
      startMin: number;
      endMin: number;
      drawKw: number;
      isPreferredType: boolean;
    } | null = null;

    let failedDueToDuration = false;
    let failedDueToCapacity = false;
    let failedDueToConflict = false;

    for (const charger of compatibleChargers) {
      const effectiveDrawKw = roundTo(Math.min(charger.powerKw, vehicleMaxChargeKw), 2);
      if (effectiveDrawKw > safeCapacityKw + 1e-6) {
        failedDueToCapacity = true;
        continue;
      }

      const rawDurationMin = Math.max(
        15,
        Math.ceil((req.calculated.energyRequiredKwh / effectiveDrawKw) * 60)
      );
      const slotDurationMin = ceilToStep(rawDurationMin);

      if (windowStart + slotDurationMin > windowEnd) {
        failedDueToDuration = true;
        continue;
      }

      const existingIntervals = chargerBookings.get(charger.id) ?? [];

      for (
        let startMin = windowStart;
        startMin + slotDurationMin <= windowEnd;
        startMin += SLOT_STEP_MIN
      ) {
        const endMin = startMin + slotDurationMin;

        const hasOverlap = existingIntervals.some(
          (iv) => startMin < iv.endMin && endMin > iv.startMin
        );
        if (hasOverlap) {
          failedDueToConflict = true;
          continue;
        }

        const startBucket = Math.floor(startMin / SLOT_STEP_MIN);
        const endBucket = Math.floor(endMin / SLOT_STEP_MIN);
        let exceedsCapacity = false;
        for (let b = startBucket; b < endBucket; b++) {
          if (gridLoadByBucket[b] + effectiveDrawKw > safeCapacityKw + 1e-6) {
            exceedsCapacity = true;
            break;
          }
        }
        if (exceedsCapacity) {
          failedDueToCapacity = true;
          continue;
        }

        const candidate = {
          charger,
          startMin,
          endMin,
          drawKw: effectiveDrawKw,
          isPreferredType: charger.type === req.preferredChargerType,
        };

        if (
          !bestPlacement ||
          (candidate.isPreferredType && !bestPlacement.isPreferredType) ||
          (candidate.isPreferredType === bestPlacement.isPreferredType &&
            candidate.endMin < bestPlacement.endMin)
        ) {
          bestPlacement = candidate;
        }
        break;
      }

      if (bestPlacement && bestPlacement.isPreferredType) {
        break;
      }
    }

    if (bestPlacement) {
      const bookings = chargerBookings.get(bestPlacement.charger.id) ?? [];
      bookings.push({ startMin: bestPlacement.startMin, endMin: bestPlacement.endMin });
      chargerBookings.set(bestPlacement.charger.id, bookings);

      const startBucket = Math.floor(bestPlacement.startMin / SLOT_STEP_MIN);
      const endBucket = Math.floor(bestPlacement.endMin / SLOT_STEP_MIN);
      for (let b = startBucket; b < endBucket; b++) {
        gridLoadByBucket[b] += bestPlacement.drawKw;
      }

      const prevDelivered = chargerEnergyDelivered.get(bestPlacement.charger.id) ?? 0;
      chargerEnergyDelivered.set(
        bestPlacement.charger.id,
        roundTo(prevDelivered + req.calculated.energyRequiredKwh, 2)
      );

      const fallbackNote = bestPlacement.isPreferredType
        ? `Matched ${CHARGER_SPECS[req.preferredChargerType].label} at ${bestPlacement.drawKw} kW effective vehicle draw.`
        : `Preferred ${CHARGER_SPECS[req.preferredChargerType].label} unavailable; routed to compatible ${bestPlacement.charger.name} (${bestPlacement.drawKw} kW draw).`;

      const bonusParts: string[] = [`urgency ${req.calculated.urgencyScore}`];
      if (waitBonus > 0) bonusParts.push(`+${waitBonus} wait`);
      if (tightSlackBonus > 0) bonusParts.push(`+${tightSlackBonus} tight-deadline`);

      decisions.push({
        requestId: req.id,
        requestCode: req.requestCode,
        vehicleLabel: req.vehicleLabel,
        vehicleType: req.vehicleType,
        priorityScore,
        urgencyLevel: req.calculated.urgencyLevel,
        waitingMinutes: req.waitingMinutes,
        outcome: 'scheduled',
        chargerId: bestPlacement.charger.id,
        chargerName: bestPlacement.charger.name,
        scheduledStartMin: bestPlacement.startMin,
        scheduledEndMin: bestPlacement.endMin,
        scheduledStartTime: formatMinutesToTime(bestPlacement.startMin),
        scheduledEndTime: formatMinutesToTime(bestPlacement.endMin),
        effectivePowerKw: bestPlacement.drawKw,
        estimatedEnergyKwh: req.calculated.energyRequiredKwh,
        explanation: `Priority ${priorityScore} (${bonusParts.join(', ')}). ${fallbackNote} Assigned ${formatMinutesToTime(bestPlacement.startMin)}–${formatMinutesToTime(bestPlacement.endMin)} before ${req.departureTime} departure.`,
      });
    } else {
      const stayMinutes = Math.max(0, windowEnd - windowStart);
      const maxCompatibleKw = Math.max(
        ...compatibleChargers.map((c) => Math.min(c.powerKw, vehicleMaxChargeKw))
      );
      const fastestMinDuration = ceilToStep(
        Math.max(15, Math.ceil((req.calculated.energyRequiredKwh / maxCompatibleKw) * 60))
      );
      const partialEnergyPossibleKwh = roundTo(maxCompatibleKw * (stayMinutes / 60), 2);

      let reason: string;
      let alternative: string;

      if (failedDueToDuration && !failedDueToConflict && !failedDueToCapacity) {
        const extraMinNeeded = fastestMinDuration - stayMinutes;
        reason = `Stay window (${stayMinutes} min, ${formatMinutesToTime(windowStart)}–${formatMinutesToTime(windowEnd)}) is shorter than the ${fastestMinDuration} min needed for ${req.calculated.energyRequiredKwh} kWh at vehicle limit ${maxCompatibleKw} kW.`;
        alternative = `Extend departure by at least ${extraMinNeeded} min (to ${formatMinutesToTime(windowEnd + extraMinNeeded)}), or request a partial ${partialEnergyPossibleKwh} kWh top-up.`;
      } else if (failedDueToCapacity && !failedDueToConflict) {
        reason = `Campus electrical capacity ceiling (${safeCapacityKw} kW) is saturated during ${formatMinutesToTime(windowStart)}–${formatMinutesToTime(windowEnd)}.`;
        alternative =
          'Shift stay to off-peak hours, reduce required top-up %, or raise campus capacity in the Infrastructure Planner.';
      } else {
        reason = `Compatible bays (${compatibleChargers.map((c) => c.name).join(', ')}) are occupied by higher-priority or longer-waiting requests during ${formatMinutesToTime(windowStart)}–${formatMinutesToTime(windowEnd)}.`;
        alternative = `Extend departure past ${req.departureTime} or arrive earlier when compatible bays are open.`;
      }

      decisions.push({
        requestId: req.id,
        requestCode: req.requestCode,
        vehicleLabel: req.vehicleLabel,
        vehicleType: req.vehicleType,
        priorityScore,
        urgencyLevel: req.calculated.urgencyLevel,
        waitingMinutes: req.waitingMinutes,
        outcome: 'unfulfillable',
        estimatedEnergyKwh: req.calculated.energyRequiredKwh,
        explanation: `Unfulfillable (Priority ${priorityScore}): ${reason}`,
        alternative,
      });
    }
  }

  for (const term of terminalRequests) {
    decisions.push({
      requestId: term.id,
      requestCode: term.requestCode,
      vehicleLabel: term.vehicleLabel,
      vehicleType: term.vehicleType,
      priorityScore: term.calculated.urgencyScore,
      urgencyLevel: term.calculated.urgencyLevel,
      waitingMinutes: term.waitingMinutes,
      outcome: term.status === 'completed' ? 'completed' : 'cancelled',
      chargerId: term.assignedChargerId,
      chargerName: term.assignedChargerName,
      scheduledStartTime: term.scheduledStartTime,
      scheduledEndTime: term.scheduledEndTime,
      estimatedEnergyKwh: term.calculated.energyRequiredKwh,
      explanation:
        term.status === 'completed'
          ? 'Session completed in campus charging history.'
          : 'Request cancelled by user.',
    });
  }

  const hourlyLoad: HourlyLoadPoint[] = [];
  for (let h = operatingStartHour; h < operatingEndHour; h++) {
    const bucketStart = Math.floor((h * 60) / SLOT_STEP_MIN);
    const bucketEnd = Math.floor(((h + 1) * 60) / SLOT_STEP_MIN);
    let peakHourKw = 0;
    for (let b = bucketStart; b < bucketEnd; b++) {
      if (gridLoadByBucket[b] > peakHourKw) {
        peakHourKw = gridLoadByBucket[b];
      }
    }

    const activeSessions = decisions.filter(
      (d) =>
        d.outcome === 'scheduled' &&
        d.scheduledStartMin !== undefined &&
        d.scheduledEndMin !== undefined &&
        d.scheduledStartMin < (h + 1) * 60 &&
        d.scheduledEndMin > h * 60
    ).length;

    hourlyLoad.push({
      hourLabel: `${String(h).padStart(2, '0')}:00`,
      hour: h,
      scheduledPowerKw: roundTo(peakHourKw, 1),
      availableCapacityKw: safeCapacityKw,
      activeSessions,
      utilizationPct: safeCapacityKw > 0 ? roundTo((peakHourKw / safeCapacityKw) * 100, 1) : 0,
    });
  }

  const operatingMinutes = Math.max(60, (operatingEndHour - operatingStartHour) * 60);
  const chargerUtilization: ChargerUtilizationSummary[] = chargers.map((charger) => {
    const intervals = chargerBookings.get(charger.id) ?? [];
    const busyMinutes = intervals.reduce((sum, iv) => sum + (iv.endMin - iv.startMin), 0);
    return {
      chargerId: charger.id,
      chargerName: charger.name,
      type: charger.type,
      powerKw: charger.powerKw,
      assignedSessions: intervals.length,
      busyMinutes,
      utilizationPct: roundTo((busyMinutes / operatingMinutes) * 100, 1),
      energyDeliveredKwh: roundTo(chargerEnergyDelivered.get(charger.id) ?? 0, 2),
    };
  });

  const scheduledDecisions = decisions.filter((d) => d.outcome === 'scheduled');
  const unfulfillableDecisions = decisions.filter((d) => d.outcome === 'unfulfillable');
  const completedDecisions = decisions.filter((d) => d.outcome === 'completed');
  const cancelledDecisions = decisions.filter((d) => d.outcome === 'cancelled');

  return {
    decisions,
    scheduledCount: scheduledDecisions.length,
    unfulfillableCount: unfulfillableDecisions.length,
    completedCount: completedDecisions.length,
    cancelledCount: cancelledDecisions.length,
    totalScheduledEnergyKwh: roundTo(
      scheduledDecisions.reduce((sum, d) => sum + d.estimatedEnergyKwh, 0),
      2
    ),
    averageWaitBonusApplied:
      activeEvaluationCount > 0 ? roundTo(waitBonusSum / activeEvaluationCount, 1) : 0,
    hourlyLoad,
    chargerUtilization,
    algorithmSteps: [
      '1. Score each active request deterministically: Urgency (0–100 from return-trip deficit, battery SoC, and deadline pressure) + Wait Fairness (+5 pts per 10 min waited, max +35) + Tight-Slack (+10 pts if slack ≤ 45 min).',
      '2. Sort queue deterministically by priority descending, breaking ties by wait time, earliest departure, and request code.',
      '3. Filter active bays strictly by vehicle-to-charger compatibility and cap charging power at the vehicle onboard/portable limit.',
      '4. Search earliest 5-minute slot within [Arrival, Departure] & campus hours with zero bay overlap and total simultaneous draw ≤ Electrical Capacity.',
      '5. If unfulfillable, report the exact bottleneck (stay duration, feeder ceiling, or bay contention) and compute a practical alternative.',
    ],
  };
}

export function applyAllocationToRequests(
  requests: ChargingRequest[],
  allocation: AllocationResult
): ChargingRequest[] {
  const byId = new Map(allocation.decisions.map((d) => [d.requestId, d]));
  return requests.map((req) => {
    const decision = byId.get(req.id);
    if (!decision) return req;
    if (req.status === 'completed' || req.status === 'cancelled') {
      return {
        ...req,
        allocationExplanation: decision.explanation,
      };
    }

    if (decision.outcome === 'scheduled') {
      return {
        ...req,
        status: 'scheduled',
        assignedChargerId: decision.chargerId,
        assignedChargerName: decision.chargerName,
        scheduledStartTime: decision.scheduledStartTime,
        scheduledEndTime: decision.scheduledEndTime,
        allocationExplanation: decision.explanation,
        unfulfillableReason: undefined,
        suggestedAlternative: undefined,
      };
    }

    return {
      ...req,
      status: 'unfulfillable',
      assignedChargerId: undefined,
      assignedChargerName: undefined,
      scheduledStartTime: undefined,
      scheduledEndTime: undefined,
      allocationExplanation: decision.explanation,
      unfulfillableReason: decision.explanation,
      suggestedAlternative: decision.alternative,
    };
  });
}
