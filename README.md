# RT-MedSched — Real-Time Monitoring System Scheduler
### Hospital Patient Monitoring CPU Scheduler Simulator

---

## Project Overview

This project simulates a **Real-Time CPU Scheduling System** for a hospital patient monitoring
environment where critical tasks (cardiac alerts, ventilator control) must not miss deadlines,
while non-critical administrative tasks (billing, lab reports) run without starving.

---

## Files

| File | Description |
|------|-------------|
| `index.html` | Main UI — interactive dashboard with tabs |
| `style.css` | Dark clinical theme with neon green accents |
| `scheduler.js` | Core scheduling algorithms + PCB class |
| `app.js` | UI logic, rendering (Gantt, metrics, analysis) |

---

## How to Run

Simply open `index.html` in any modern browser. No server needed.

```
double-click  index.html
```

---

## Features

### Scheduling Algorithms Implemented

#### 1. FCFS — First Come First Serve
- Non-preemptive
- Processes run in arrival order
- Simple but ignores urgency

#### 2. Priority Scheduling (Non-Preemptive)
- Selects highest-priority ready process
- Runs to completion before switching
- Risk of starvation for low-priority tasks

#### 3. Round Robin (Configurable Quantum)
- Time-slice based fair scheduling
- Configurable quantum (default: 3 units)
- Good responsiveness, poor deadline guarantee

#### 4. Preemptive Priority + Aging ⭐ (Recommended)
- Preemptive: higher-priority arrivals interrupt current process
- Priority Aging: waiting processes gain priority over time
- Prevents starvation while honoring critical deadlines

---

## Process Control Block (PCB) Fields

```
PCB {
  pid              - Unique process ID
  name             - Task name (e.g. "Cardiac Monitor")
  arrivalTime      - Time the process enters the system
  burstTime        - Total CPU time required
  remainingTime    - CPU time still needed (used in preemptive)
  priority         - Scheduling priority (1 = highest, 10 = lowest)
  originalPriority - Priority before aging adjustments
  deadline         - Absolute deadline in time units
  isCritical       - Boolean: life-critical task flag
  state            - Current state: NEW/READY/RUNNING/WAITING/TERMINATED
  stateHistory     - List of (state, time) transitions
  startTime        - When process first ran
  finishTime       - When process completed
  waitingTime      - Total time spent waiting in ready queue
  turnaroundTime   - finishTime - arrivalTime
  responseTime     - startTime - arrivalTime (first CPU access)
  agingCounter     - Tracks aging ticks for priority boost
  deadlineMet      - Boolean: finished before deadline?
}
```

---

## State Transitions

```
NEW → READY → RUNNING → TERMINATED
                  ↓           
               WAITING (preempted) → READY
```

| State | Trigger |
|-------|---------|
| NEW | Process created |
| READY | Arrives in system / preempted |
| RUNNING | Selected by scheduler |
| WAITING | Preempted by higher-priority process |
| TERMINATED | Burst time exhausted |

---

## Performance Metrics

| Metric | Formula |
|--------|---------|
| Waiting Time | Turnaround - Burst |
| Turnaround Time | Finish - Arrival |
| Response Time | First_CPU_Start - Arrival |
| Throughput | Processes / Total_Time |
| CPU Utilization | Busy_Time / Total_Time × 100 |
| Deadline Satisfaction | Met_Deadlines / Total × 100 |

---

## Priority Aging Algorithm

```
Every AGING_INTERVAL time units:
  For each process in READY queue:
    agingCounter++
    if agingCounter >= AGING_INTERVAL:
      priority = max(0, priority - AGING_AMOUNT)
      agingCounter = 0
```

This ensures no process waits indefinitely — its effective priority climbs
until it gets scheduled.

---

## Preset Scenarios

| Scenario | Description |
|----------|-------------|
| 🚨 Emergency | High-criticality tasks, tight deadlines |
| 🏥 ICU Ward | Mix of real-time monitors + admin |
| 🩺 General | Moderate load, balanced mix |
| ⚗️ Mixed Load | Stress test with varied burst times |

---

## Recommendations (Real-Time Systems)

1. **Use Preemptive Priority** as primary scheduler
2. **Implement Aging** to prevent starvation
3. **Multi-Level Queues**: Critical (PP) → Semi-Critical (RR) → Non-Critical (FCFS)
4. **Consider EDF** (Earliest Deadline First) for critical-only queues
5. **Consider RMS** (Rate Monotonic) for periodic tasks like heart rate logging
6. **Load shedding**: Auto-drop low-priority tasks if deadline miss rate rises
7. **Avoid pure Round Robin** for life-critical workloads

---

## Algorithm Comparison Summary

| Metric | FCFS | Priority | Round Robin | Preemptive+Aging |
|--------|------|----------|-------------|-----------------|
| Preemption | ✗ | ✗ | ✓ (quantum) | ✓ (instant) |
| Starvation | Possible | High Risk | No | No (aging) |
| Critical Deadlines | Poor | Good | Moderate | Best |
| Fairness | Moderate | Poor | Best | Good |
| Overhead | Lowest | Low | Medium | Medium |
| Real-Time Suitable | ✗ | Partial | ✗ | ✓ |

---

## Author

Operating Systems Course Project  
Topic: Real-Time Monitoring System Scheduler — Hospital Patient Monitoring
