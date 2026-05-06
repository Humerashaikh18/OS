// ============================================================
// PCB - Process Control Block
// ============================================================
class PCB {
  constructor({ pid, name, arrivalTime, burstTime, priority, deadline, isCritical }) {
    this.pid = pid;
    this.name = name;
    this.arrivalTime = arrivalTime;
    this.burstTime = burstTime;
    this.remainingTime = burstTime;
    this.priority = priority;           // lower number = higher priority
    this.originalPriority = priority;
    this.deadline = deadline;           // absolute deadline (time units)
    this.isCritical = isCritical;

    // State tracking
    this.state = 'NEW';                 // NEW → READY → RUNNING → WAITING → TERMINATED
    this.startTime = null;
    this.finishTime = null;
    this.waitingTime = 0;
    this.turnaroundTime = 0;
    this.responseTime = null;
    this.agingCounter = 0;              // for priority aging
    this.deadlineMet = null;
    this.stateHistory = [{ state: 'NEW', time: arrivalTime }];
  }

  setState(state, time) {
    this.state = state;
    this.stateHistory.push({ state, time });
  }

  clone() {
    return Object.assign(Object.create(PCB.prototype), JSON.parse(JSON.stringify(this)));
  }
}

// ============================================================
// Gantt Chart Entry
// ============================================================
class GanttEntry {
  constructor(pid, name, start, end, isCritical) {
    this.pid = pid;
    this.name = name;
    this.start = start;
    this.end = end;
    this.isCritical = isCritical;
  }
}

// ============================================================
// FCFS Scheduler
// ============================================================
function scheduleFCFS(processes) {
  const procs = processes.map(p => p.clone()).sort((a, b) => a.arrivalTime - b.arrivalTime);
  const gantt = [];
  let time = 0;
  const completed = [];

  for (const p of procs) {
    if (time < p.arrivalTime) time = p.arrivalTime;
    p.setState('RUNNING', time);
    p.startTime = time;
    if (p.responseTime === null) p.responseTime = time - p.arrivalTime;

    gantt.push(new GanttEntry(p.pid, p.name, time, time + p.burstTime, p.isCritical));
    time += p.burstTime;

    p.finishTime = time;
    p.turnaroundTime = p.finishTime - p.arrivalTime;
    p.waitingTime = p.turnaroundTime - p.burstTime;
    p.deadlineMet = p.finishTime <= p.deadline;
    p.setState('TERMINATED', time);
    completed.push(p);
  }

  return { gantt, completed, algorithmName: 'FCFS' };
}

// ============================================================
// Priority Scheduling (Non-Preemptive) Scheduler
// ============================================================
function schedulePriority(processes) {
  const procs = processes.map(p => p.clone());
  const gantt = [];
  let time = 0;
  const completed = [];
  const ready = [];
  let remaining = [...procs].sort((a, b) => a.arrivalTime - b.arrivalTime);

  while (completed.length < procs.length) {
    // Add arrived processes to ready queue
    remaining = remaining.filter(p => {
      if (p.arrivalTime <= time) { ready.push(p); return false; }
      return true;
    });

    if (ready.length === 0) {
      time = remaining[0]?.arrivalTime ?? time + 1;
      continue;
    }

    // Pick highest priority (lowest number), break ties by arrival
    ready.sort((a, b) => a.priority - b.priority || a.arrivalTime - b.arrivalTime);
    const p = ready.shift();

    p.setState('RUNNING', time);
    p.startTime = time;
    if (p.responseTime === null) p.responseTime = time - p.arrivalTime;

    gantt.push(new GanttEntry(p.pid, p.name, time, time + p.burstTime, p.isCritical));
    time += p.burstTime;

    p.finishTime = time;
    p.turnaroundTime = p.finishTime - p.arrivalTime;
    p.waitingTime = p.turnaroundTime - p.burstTime;
    p.deadlineMet = p.finishTime <= p.deadline;
    p.setState('TERMINATED', time);
    completed.push(p);
  }

  return { gantt, completed, algorithmName: 'Priority (Non-Preemptive)' };
}

// ============================================================
// Round Robin Scheduler
// ============================================================
function scheduleRoundRobin(processes, quantum = 3) {
  const procs = processes.map(p => p.clone());
  const gantt = [];
  let time = 0;
  const completed = [];
  const queue = [];
  let remaining = [...procs].sort((a, b) => a.arrivalTime - b.arrivalTime);
  let idx = 0;

  // Seed first arrivals
  while (idx < remaining.length && remaining[idx].arrivalTime <= time) {
    queue.push(remaining[idx++]);
  }

  while (completed.length < procs.length) {
    if (queue.length === 0) {
      if (idx < remaining.length) {
        time = remaining[idx].arrivalTime;
        while (idx < remaining.length && remaining[idx].arrivalTime <= time) {
          queue.push(remaining[idx++]);
        }
      }
      continue;
    }

    const p = queue.shift();
    if (p.responseTime === null) p.responseTime = time - p.arrivalTime;
    p.setState('RUNNING', time);

    const execTime = Math.min(quantum, p.remainingTime);
    gantt.push(new GanttEntry(p.pid, p.name, time, time + execTime, p.isCritical));
    time += execTime;
    p.remainingTime -= execTime;

    // Admit new arrivals that came in during this slice
    while (idx < remaining.length && remaining[idx].arrivalTime <= time) {
      queue.push(remaining[idx++]);
    }

    if (p.remainingTime <= 0) {
      p.finishTime = time;
      p.turnaroundTime = p.finishTime - p.arrivalTime;
      p.waitingTime = p.turnaroundTime - p.burstTime;
      p.deadlineMet = p.finishTime <= p.deadline;
      p.setState('TERMINATED', time);
      completed.push(p);
    } else {
      p.setState('READY', time);
      queue.push(p);
    }
  }

  return { gantt, completed, algorithmName: `Round Robin (q=${quantum})` };
}

// ============================================================
// Preemptive Priority with Aging Scheduler
// ============================================================
function schedulePreemptivePriorityAging(processes, agingInterval = 5, agingAmount = 1) {
  const procs = processes.map(p => p.clone());
  const gantt = [];
  let time = 0;
  const completed = [];
  const ready = [];
  let current = null;
  let lastAgingTime = 0;
  let maxTime = processes.reduce((s, p) => s + p.burstTime, 0) + 
                Math.max(...processes.map(p => p.arrivalTime)) + 50;

  const arrivedPids = new Set();

  while (completed.length < procs.length && time <= maxTime) {
    // Admit newly arrived processes
    for (const p of procs) {
      if (p.arrivalTime <= time && !arrivedPids.has(p.pid) && p.state !== 'TERMINATED') {
        arrivedPids.add(p.pid);
        p.setState('READY', time);
        ready.push(p);
      }
    }

    // Apply aging every agingInterval ticks
    if (time - lastAgingTime >= agingInterval) {
      for (const p of ready) {
        p.agingCounter++;
        if (p.agingCounter >= agingInterval) {
          p.priority = Math.max(0, p.priority - agingAmount);
          p.agingCounter = 0;
        }
      }
      lastAgingTime = time;
    }

    // Pick highest priority from ready queue
    ready.sort((a, b) => a.priority - b.priority || a.arrivalTime - b.arrivalTime);
    const next = ready[0] ?? null;

    // Preempt current if next has higher priority
    if (current && next && next.priority < current.priority) {
      current.setState('READY', time);
      if (!ready.includes(current)) ready.push(current);
      current = null;
    }

    if (!current && ready.length > 0) {
      current = ready.shift();
      if (current.responseTime === null) current.responseTime = time - current.arrivalTime;
      current.setState('RUNNING', time);
    }

    if (!current) { time++; continue; }

    // Execute one tick
    const lastGantt = gantt[gantt.length - 1];
    if (lastGantt && lastGantt.pid === current.pid && lastGantt.end === time) {
      lastGantt.end++;
    } else {
      gantt.push(new GanttEntry(current.pid, current.name, time, time + 1, current.isCritical));
    }

    current.remainingTime--;
    time++;

    if (current.remainingTime <= 0) {
      current.finishTime = time;
      current.turnaroundTime = current.finishTime - current.arrivalTime;
      current.waitingTime = current.turnaroundTime - current.burstTime;
      current.deadlineMet = current.finishTime <= current.deadline;
      current.setState('TERMINATED', time);
      completed.push(current);
      current = null;
    }
  }

  // Restore original priorities for display
  completed.forEach(p => { p.priorityBoostApplied = p.priority < p.originalPriority; });

  return { gantt, completed, algorithmName: 'Preemptive Priority + Aging' };
}

// ============================================================
// Metrics Calculator
// ============================================================
function calculateMetrics(result) {
  const { completed, gantt, algorithmName } = result;
  const n = completed.length;
  if (n === 0) return {};

  const avgWaiting = completed.reduce((s, p) => s + p.waitingTime, 0) / n;
  const avgTurnaround = completed.reduce((s, p) => s + p.turnaroundTime, 0) / n;
  const avgResponse = completed.reduce((s, p) => s + (p.responseTime ?? 0), 0) / n;
  const totalTime = Math.max(...completed.map(p => p.finishTime)) - 
                    Math.min(...completed.map(p => p.arrivalTime));
  const throughput = n / totalTime;
  const deadlineMet = completed.filter(p => p.deadlineMet).length;
  const deadlineSatisfactionRate = (deadlineMet / n) * 100;
  const criticalMissed = completed.filter(p => p.isCritical && !p.deadlineMet).length;

  // CPU Utilization
  let busyTime = 0;
  for (const g of gantt) busyTime += (g.end - g.start);
  const cpuUtilization = (busyTime / totalTime) * 100;

  return {
    algorithmName,
    avgWaiting: +avgWaiting.toFixed(2),
    avgTurnaround: +avgTurnaround.toFixed(2),
    avgResponse: +avgResponse.toFixed(2),
    throughput: +throughput.toFixed(4),
    deadlineSatisfactionRate: +deadlineSatisfactionRate.toFixed(1),
    cpuUtilization: +cpuUtilization.toFixed(1),
    criticalMissed,
    totalProcesses: n,
    deadlineMet,
  };
}

// ============================================================
// Export
// ============================================================
if (typeof module !== 'undefined') {
  module.exports = { PCB, GanttEntry, scheduleFCFS, schedulePriority, scheduleRoundRobin, schedulePreemptivePriorityAging, calculateMetrics };
}
