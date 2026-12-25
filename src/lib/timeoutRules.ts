import { DbTimeout } from "@/types/database";

interface TimeoutAllocation {
  fullTimeouts: number;
  thirtySecondTimeouts: number;
}

interface TimeoutsWithPeriod extends DbTimeout {
  period_number: number;
}

/**
 * Get timeout allocation based on period number and regular time usage
 * High School & NCAA Rules:
 * - Regular Time (Q1-Q4): 3 full timeouts + 1 thirty-second timeout
 * - Overtime: 1 new full timeout + carry over unused thirty-second
 */
export function getTimeoutAllocation(
  periodNumber: number,
  regularTimeThirtyUsed: number
): TimeoutAllocation {
  // Regular time (Q1-Q4)
  if (periodNumber <= 4) {
    return {
      fullTimeouts: 3,
      thirtySecondTimeouts: 1
    };
  }
  
  // Overtime (Q5+) - get 1 new full, carry over :30 if unused
  return {
    fullTimeouts: 1,
    thirtySecondTimeouts: regularTimeThirtyUsed < 1 ? 1 : 0
  };
}

/**
 * Calculate remaining timeouts for a team given all timeouts taken
 */
export function calculateRemainingTimeouts(
  timeouts: TimeoutsWithPeriod[],
  currentPeriodNumber: number,
  teamType: 'team' | 'opponent'
): { fullRemaining: number; thirtyRemaining: number } {
  // Filter timeouts for this team
  const teamTimeouts = timeouts.filter(t => t.team_type === teamType);
  
  // Separate regular time (Q1-Q4) and overtime (Q5+)
  const regularTimeTimeouts = teamTimeouts.filter(t => t.period_number <= 4);
  const overtimeTimeouts = teamTimeouts.filter(t => t.period_number > 4);
  
  // Count usage in regular time
  const regFullUsed = regularTimeTimeouts.filter(t => t.timeout_type === 'full').length;
  const regThirtyUsed = regularTimeTimeouts.filter(t => t.timeout_type === 'thirty_second').length;
  
  if (currentPeriodNumber <= 4) {
    // Regular time - simple allocation
    return {
      fullRemaining: 3 - regFullUsed,
      thirtyRemaining: 1 - regThirtyUsed
    };
  } else {
    // Overtime - get fresh allocation based on regular time usage
    const allocation = getTimeoutAllocation(currentPeriodNumber, regThirtyUsed);
    
    // Count OT usage
    const otFullUsed = overtimeTimeouts.filter(t => t.timeout_type === 'full').length;
    const otThirtyUsed = overtimeTimeouts.filter(t => t.timeout_type === 'thirty_second').length;
    
    return {
      fullRemaining: allocation.fullTimeouts - otFullUsed,
      thirtyRemaining: allocation.thirtySecondTimeouts - otThirtyUsed
    };
  }
}
