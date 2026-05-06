// ============================================================
// RT-MedSched — Application Logic
// ============================================================

// ---- Live Clock ----
function updateClock() {
  const now = new Date();
  document.getElementById('liveClock').textContent =
    now.toTimeString().slice(0, 8);
}
setInterval(updateClock, 1000);
updateClock();

// ---- PID Counter ----
let pidCounter = 1;
let simResults = [];

// ---- Preset Scenarios ----
const PRESETS = {
  emergency: [
    { name: 'Cardiac Arrest', arrival: 0, burst: 3, priority: 1, deadline: 5, critical: true },
    { name: 'Seizure Monitor', arrival: 1, burst: 4, priority: 2, deadline: 8, critical: true },
    { name: 'ICU Vitals',     arrival: 2, burst: 5, priority: 3, deadline: 12, critical: true },
    { name: 'Blood Glucose',  arrival: 3, burst: 3, priority: 5, deadline: 20, critical: false },
    { name: 'Drug Alarm',     arrival: 4, burst: 2, priority: 4, deadline: 15, critical: false },
    { name: 'X-Ray Queue',    arrival: 5, burst: 6, priority: 8, deadline: 30, critical: false },
  ],
  icu: [
    { name: 'Resp Monitor',   arrival: 0, burst: 4, priority: 1, deadline: 6,  critical: true  },
    { name: 'Heart Rate Log', arrival: 0, burst: 3, priority: 2, deadline: 10, critical: true  },
    { name: 'BP Sensor',      arrival: 1, burst: 5, priority: 3, deadline: 14, critical: false },
    { name: 'SpO2 Alert',     arrival: 2, burst: 2, priority: 1, deadline: 5,  critical: true  },
    { name: 'Nurse Notify',   arrival: 3, burst: 3, priority: 6, deadline: 25, critical: false },
    { name: 'Billing Log',    arrival: 4, burst: 7, priority: 9, deadline: 50, critical: false },
    { name: 'Lab Results',    arrival: 5, burst: 4, priority: 5, deadline: 20, critical: false },
  ],
  general: [
    { name: 'Triage Scan',    arrival: 0, burst: 5, priority: 4, deadline: 18, critical: false },
    { name: 'ECG Analysis',   arrival: 1, burst: 4, priority: 2, deadline: 10, critical: true  },
    { name: 'Med Reminder',   arrival: 2, burst: 2, priority: 6, deadline: 30, critical: false },
    { name: 'Allergy Check',  arrival: 3, burst: 3, priority: 3, deadline: 12, critical: false },
    { name: 'Patient Reg',    arrival: 4, burst: 6, priority: 8, deadline: 40, critical: false },
  ],
  mixed: [
    { name: 'Defibrillator',  arrival: 0, burst: 2, priority: 1, deadline: 4,  critical: true  },
    { name: 'Ventilator Ctrl',arrival: 0, burst: 6, priority: 1, deadline: 8,  critical: true  },
    { name: 'CT Scan Queue',  arrival: 1, burst: 8, priority: 4, deadline: 20, critical: false },
    { name: 'Drug Dispense',  arrival: 2, burst: 3, priority: 2, deadline: 8,  critical: true  },
    { name: 'Cafeteria Order',arrival: 2, burst: 5, priority: 9, deadline: 60, critical: false },
    { name: 'Alarm Silence',  arrival: 3, burst: 1, priority: 3, deadline: 6,  critical: true  },
    { name: 'Report Gen',     arrival: 4, burst: 9, priority: 8, deadline: 50, critical: false },
    { name: 'Staff Schedule', arrival: 5, burst: 4, priority: 7, deadline: 40, critical: false },
  ],
};

function loadPreset(name) {
  clearProcesses(false);
  const procs = PRESETS[name];
  procs.forEach(p => addProcess(p));
}

// ---- Process Table ----
function addProcess(data = {}) {
  const tbody = document.getElementById('procBody');
  const tpl = document.getElementById('procRowTpl').content.cloneNode(true);
  const row = tpl.querySelector('tr');

  const pid = pidCounter++;
  row.dataset.pid = pid;

  row.querySelector('.pid-badge').textContent = `P${pid}`;
  row.querySelectorAll('input')[0].value = data.name ?? `Task-${pid}`;
  row.querySelectorAll('input')[1].value = data.arrival ?? 0;
  row.querySelectorAll('input')[2].value = data.burst ?? 4;
  row.querySelectorAll('input')[3].value = data.priority ?? 5;
  row.querySelectorAll('input')[4].value = data.deadline ?? 20;
  row.querySelector('.crit-check').checked = data.critical ?? false;

  if (data.critical) row.classList.add('critical-row');
  row.querySelector('.crit-check').addEventListener('change', function() {
    row.classList.toggle('critical-row', this.checked);
  });

  tbody.appendChild(row);
}

function deleteRow(btn) {
  btn.closest('tr').remove();
}

function clearProcesses(resetCounter = true) {
  document.getElementById('procBody').innerHTML = '';
  if (resetCounter) pidCounter = 1;
}

// ---- Read Processes from Table ----
function readProcesses() {
  const rows = document.querySelectorAll('#procBody tr');
  const procs = [];
  let id = 1;
  rows.forEach(row => {
    const inputs = row.querySelectorAll('input');
    const name     = inputs[0].value.trim() || `P${id}`;
    const arrival  = parseInt(inputs[1].value) || 0;
    const burst    = Math.max(1, parseInt(inputs[2].value) || 1);
    const priority = Math.max(1, parseInt(inputs[3].value) || 5);
    const deadline = Math.max(burst, parseInt(inputs[4].value) || 20);
    const crit     = row.querySelector('.crit-check').checked;
    procs.push(new PCB({ pid: id, name, arrivalTime: arrival, burstTime: burst, priority, deadline, isCritical: crit }));
    id++;
  });
  return procs;
}

// ---- Run Simulation ----
function runSimulation() {
  const procs = readProcesses();
  if (procs.length === 0) {
    alert('Please add at least one process.');
    return;
  }

  const quantum = parseInt(document.getElementById('rrQuantum').value) || 3;
  const agingInt = parseInt(document.getElementById('agingInterval').value) || 5;
  const agingAmt = parseInt(document.getElementById('agingAmount').value) || 1;

  simResults = [
    scheduleFCFS(procs),
    schedulePriority(procs),
    scheduleRoundRobin(procs, quantum),
    schedulePreemptivePriorityAging(procs, agingInt, agingAmt),
  ].map(r => ({ ...r, metrics: calculateMetrics(r) }));

  renderGantt(simResults);
  renderMetrics(simResults);
  renderPCB(simResults);
  renderStates(simResults);
  renderAnalysis(simResults);
}

// ---- GANTT RENDERING ----
const ALGO_COLORS = {
  'FCFS': 'var(--fcfs-color)',
  'Priority (Non-Preemptive)': 'var(--prio-color)',
  'Round Robin': 'var(--rr-color)',
  'Preemptive Priority + Aging': 'var(--aging-color)',
};
const ALGO_CLASSES = ['fcfs', 'priority', 'rr', 'aging'];
const PID_COLORS = [
  '#3d9eff','#00FFB2','#ffb800','#ff3d5a','#b06aff',
  '#ff7a3d','#3dfff0','#ffd93d','#a8ff78','#ff78a8'
];

function renderGantt(results) {
  const container = document.getElementById('ganttContainer');
  container.innerHTML = '';
  const SCALE = 24; // px per time unit

  results.forEach((res, ri) => {
    const section = document.createElement('div');
    section.className = 'gantt-section';
    section.style.animationDelay = `${ri * 0.08}s`;

    const title = document.createElement('div');
    title.className = 'gantt-algo-title';
    title.style.color = Object.values(ALGO_COLORS)[ri];
    title.textContent = res.algorithmName;
    section.appendChild(title);

    const wrap = document.createElement('div');
    wrap.className = 'gantt-wrap';

    // Build track
    const track = document.createElement('div');
    track.className = 'gantt-track';

    const gantt = res.gantt;
    const maxTime = gantt.length ? Math.max(...gantt.map(g => g.end)) : 0;

    // Fill in idle gaps
    const bars = [];
    let prev = gantt[0]?.start ?? 0;
    for (const g of gantt) {
      if (g.start > prev) bars.push({ idle: true, start: prev, end: g.start });
      bars.push(g);
      prev = g.end;
    }

    bars.forEach(bar => {
      const width = (bar.end - bar.start) * SCALE;
      const div = document.createElement('div');
      div.className = `gantt-bar ${bar.idle ? 'idle' : bar.isCritical ? 'critical' : 'normal'}`;
      div.style.width = `${Math.max(width, 18)}px`;
      if (!bar.idle) {
        // Color per PID
        const pidIdx = (bar.pid - 1) % PID_COLORS.length;
        if (bar.isCritical) {
          div.style.background = `linear-gradient(135deg, ${PID_COLORS[pidIdx]}22, ${PID_COLORS[pidIdx]}44)`;
          div.style.borderColor = PID_COLORS[pidIdx];
          div.style.color = PID_COLORS[pidIdx];
          div.style.boxShadow = `0 0 6px ${PID_COLORS[pidIdx]}44`;
        } else {
          div.style.background = `${PID_COLORS[pidIdx]}18`;
          div.style.borderColor = `${PID_COLORS[pidIdx]}60`;
          div.style.color = PID_COLORS[pidIdx];
        }
        div.title = `P${bar.pid}: ${bar.name}\n[${bar.start} → ${bar.end}]`;
      }

      const label = document.createElement('span');
      label.className = 'gantt-bar-label';
      label.textContent = bar.idle ? 'IDLE' : `P${bar.pid}`;
      div.appendChild(label);
      track.appendChild(div);
    });

    // Timeline
    const timeline = document.createElement('div');
    timeline.className = 'gantt-timeline';
    timeline.style.position = 'relative';
    timeline.style.height = '16px';
    timeline.style.width = `${maxTime * SCALE + 40}px`;

    const step = maxTime <= 20 ? 1 : maxTime <= 50 ? 5 : 10;
    for (let t = 0; t <= maxTime; t += step) {
      const tick = document.createElement('span');
      tick.className = 'gantt-tick';
      tick.style.left = `${t * SCALE + 1}px`;
      tick.textContent = t;
      timeline.appendChild(tick);
    }

    wrap.appendChild(track);
    wrap.appendChild(timeline);
    section.appendChild(wrap);
    container.appendChild(section);
  });
}

// ---- METRICS RENDERING ----
function renderMetrics(results) {
  const container = document.getElementById('metricsContainer');
  container.innerHTML = '';

  // Summary KPIs (best algo)
  const bestDeadline = results.reduce((b, r) =>
    r.metrics.deadlineSatisfactionRate >= b.metrics.deadlineSatisfactionRate ? r : b, results[0]);
  const bestWaiting = results.reduce((b, r) =>
    r.metrics.avgWaiting <= b.metrics.avgWaiting ? r : b, results[0]);

  const summaryRow = document.createElement('div');
  summaryRow.className = 'summary-row';
  const summaryData = [
    { val: results[0].metrics.totalProcesses, label: 'Total Processes' },
    { val: `${bestDeadline.metrics.deadlineSatisfactionRate}%`, label: 'Best Deadline Rate' },
    { val: bestWaiting.metrics.avgWaiting, label: 'Best Avg Wait (units)' },
    { val: results[3].metrics.criticalMissed === 0 ? '✓' : `${results[3].metrics.criticalMissed} missed`, label: 'Critical Missed (Aging)' },
  ];
  summaryData.forEach(d => {
    const kpi = document.createElement('div');
    kpi.className = 'summary-kpi';
    kpi.innerHTML = `<div class="summary-kpi-val">${d.val}</div><div class="summary-kpi-label">${d.label}</div>`;
    summaryRow.appendChild(kpi);
  });
  container.appendChild(summaryRow);

  // Per-algorithm cards
  const grid = document.createElement('div');
  grid.className = 'metrics-grid';

  results.forEach((res, ri) => {
    const m = res.metrics;
    const cls = ALGO_CLASSES[ri];
    const card = document.createElement('div');
    card.className = `metric-card ${cls}`;
    card.style.animationDelay = `${ri * 0.09}s`;

    const dlClass = m.deadlineSatisfactionRate >= 80 ? 'good' : m.deadlineSatisfactionRate >= 50 ? 'warn' : 'bad';
    const wClass  = m.avgWaiting < 10 ? 'good' : m.avgWaiting < 20 ? 'warn' : 'bad';

    card.innerHTML = `
      <div class="metric-algo-name">${m.algorithmName}</div>
      <div class="metric-rows">
        <div class="metric-row">
          <span class="metric-label">Avg Waiting Time</span>
          <span class="metric-val ${wClass}">${m.avgWaiting} u</span>
        </div>
        <div class="metric-row">
          <span class="metric-label">Avg Turnaround</span>
          <span class="metric-val">${m.avgTurnaround} u</span>
        </div>
        <div class="metric-row">
          <span class="metric-label">Avg Response Time</span>
          <span class="metric-val">${m.avgResponse} u</span>
        </div>
        <div class="metric-row">
          <span class="metric-label">Throughput</span>
          <span class="metric-val">${m.throughput} proc/u</span>
        </div>
        <div class="metric-row">
          <span class="metric-label">CPU Utilization</span>
          <span class="metric-val">${m.cpuUtilization}%</span>
        </div>
        <div class="metric-row">
          <span class="metric-label">Deadlines Met</span>
          <span class="metric-val ${dlClass}">${m.deadlineMet}/${m.totalProcesses} (${m.deadlineSatisfactionRate}%)</span>
        </div>
        <div class="metric-row">
          <span class="metric-label">Critical Missed</span>
          <span class="metric-val ${m.criticalMissed > 0 ? 'bad' : 'good'}">${m.criticalMissed}</span>
        </div>
      </div>
      <div class="bar-row" style="margin-top:10px">
        <div class="bar-label-row"><span>Deadline Satisfaction</span><span>${m.deadlineSatisfactionRate}%</span></div>
        <div class="mini-bar-track">
          <div class="mini-bar-fill" style="width:${m.deadlineSatisfactionRate}%; background:${Object.values(ALGO_COLORS)[ri]};"></div>
        </div>
      </div>
      <div class="bar-row" style="margin-top:6px">
        <div class="bar-label-row"><span>CPU Utilization</span><span>${m.cpuUtilization}%</span></div>
        <div class="mini-bar-track">
          <div class="mini-bar-fill" style="width:${m.cpuUtilization}%; background:#3d9eff55;"></div>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });

  container.appendChild(grid);
}

// ---- PCB RENDERING ----
function renderPCB(results) {
  const container = document.getElementById('pcbContainer');
  container.innerHTML = '';

  results.forEach((res, ri) => {
    const section = document.createElement('div');
    section.className = 'pcb-section';
    section.style.animationDelay = `${ri * 0.08}s`;

    const title = document.createElement('div');
    title.className = 'pcb-section-title';
    title.style.color = Object.values(ALGO_COLORS)[ri];
    title.textContent = `▸ ${res.algorithmName}`;
    section.appendChild(title);

    const tbl = document.createElement('table');
    tbl.className = 'pcb-tbl';
    tbl.innerHTML = `
      <thead>
        <tr>
          <th>PID</th><th>Name</th><th>Arrival</th><th>Burst</th>
          <th>Priority</th><th>Start</th><th>Finish</th>
          <th>Wait</th><th>TAT</th><th>Response</th>
          <th>Deadline</th><th>Deadline Met</th><th>Critical</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody = tbl.querySelector('tbody');

    res.completed.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="pid-badge">P${p.pid}</span></td>
        <td>${p.name}</td>
        <td>${p.arrivalTime}</td>
        <td>${p.burstTime}</td>
        <td>${p.priority}${p.priority < p.originalPriority ? ` <span style="color:var(--accent);font-size:0.6rem">(↑aged from ${p.originalPriority})</span>` : ''}</td>
        <td>${p.startTime ?? '-'}</td>
        <td>${p.finishTime}</td>
        <td>${p.waitingTime}</td>
        <td>${p.turnaroundTime}</td>
        <td>${p.responseTime}</td>
        <td>${p.deadline}</td>
        <td><span class="status-pill ${p.deadlineMet ? 'status-met' : 'status-miss'}">${p.deadlineMet ? '✓ Met' : '✗ Missed'}</span></td>
        <td style="color:${p.isCritical ? 'var(--red)' : 'var(--text-muted)'}">${p.isCritical ? '🔴 YES' : '○ No'}</td>
      `;
      tbody.appendChild(tr);
    });

    section.appendChild(tbl);
    container.appendChild(section);
  });
}

// ---- STATE TRANSITIONS RENDERING ----
function renderStates(results) {
  const container = document.getElementById('statesContainer');
  container.innerHTML = '';

  // Use the last algo (Preemptive Aging) as most detailed; show all 4 for P1
  results.forEach((res, ri) => {
    const heading = document.createElement('div');
    heading.style.cssText = `font-family:'Space Mono',monospace;font-size:0.7rem;color:${Object.values(ALGO_COLORS)[ri]};text-transform:uppercase;letter-spacing:1.5px;margin:18px 0 10px;`;
    heading.textContent = `▸ ${res.algorithmName}`;
    container.appendChild(heading);

    const sc = document.createElement('div');
    sc.className = 'state-container';

    res.completed.forEach(p => {
      const pDiv = document.createElement('div');
      pDiv.className = 'state-process';

      const pName = document.createElement('div');
      pName.className = 'state-proc-name';
      pName.textContent = `P${p.pid} — ${p.name} ${p.isCritical ? '🔴 Critical' : ''}`;
      pDiv.appendChild(pName);

      const flow = document.createElement('div');
      flow.className = 'state-flow';

      p.stateHistory.forEach((s, i) => {
        const node = document.createElement('div');
        node.className = `state-node state-${s.state}`;
        node.innerHTML = `${s.state}<br><span class="state-time">t=${s.time}</span>`;
        flow.appendChild(node);
        if (i < p.stateHistory.length - 1) {
          const arrow = document.createElement('span');
          arrow.className = 'state-arrow';
          arrow.textContent = '→';
          flow.appendChild(arrow);
        }
      });

      pDiv.appendChild(flow);
      sc.appendChild(pDiv);
    });

    container.appendChild(sc);
  });
}

// ---- ANALYSIS RENDERING ----
function renderAnalysis(results) {
  const container = document.getElementById('analysisContainer');
  container.innerHTML = '';

  const metrics = results.map(r => r.metrics);
  const best = (arr, fn, dir = 'min') =>
    arr.reduce((b, m) => dir === 'min' ? (fn(m) < fn(b) ? m : b) : (fn(m) > fn(b) ? m : b), arr[0]);

  const bestDL = best(metrics, m => m.deadlineSatisfactionRate, 'max');
  const bestWait = best(metrics, m => m.avgWaiting, 'min');
  const bestTAT = best(metrics, m => m.avgTurnaround, 'min');
  const bestCPU = best(metrics, m => m.cpuUtilization, 'max');

  // Overview
  const overview = document.createElement('div');
  overview.className = 'analysis-block';
  overview.innerHTML = `
    <div class="analysis-title">📋 Simulation Overview</div>
    <div class="analysis-text">
      Simulation ran <strong>${metrics[0].totalProcesses} processes</strong> through four scheduling algorithms.
      The hospital workload includes both <strong style="color:var(--red)">critical real-time tasks</strong>
      (cardiac monitors, ventilators) and non-critical administrative tasks.
      Priority aging was configured to boost starved processes every
      <strong>${document.getElementById('agingInterval').value}</strong> time units.
    </div>
    <div class="comparison-grid" style="margin-top:12px">
      <div class="comp-cell">
        <div class="comp-cell-title">Best Deadline Rate<span class="winner-badge">🏆 Winner</span></div>
        <div class="comp-cell-body"><strong style="color:var(--accent)">${bestDL.algorithmName}</strong> — ${bestDL.deadlineSatisfactionRate}% deadlines met</div>
      </div>
      <div class="comp-cell">
        <div class="comp-cell-title">Best Avg Waiting Time</div>
        <div class="comp-cell-body"><strong style="color:var(--accent)">${bestWait.algorithmName}</strong> — ${bestWait.avgWaiting} time units</div>
      </div>
      <div class="comp-cell">
        <div class="comp-cell-title">Best Turnaround Time</div>
        <div class="comp-cell-body"><strong style="color:var(--accent)">${bestTAT.algorithmName}</strong> — ${bestTAT.avgTurnaround} units</div>
      </div>
      <div class="comp-cell">
        <div class="comp-cell-title">Best CPU Utilization</div>
        <div class="comp-cell-body"><strong style="color:var(--accent)">${bestCPU.algorithmName}</strong> — ${bestCPU.cpuUtilization}%</div>
      </div>
    </div>
  `;
  container.appendChild(overview);

  // Algorithm Comparison
  const comparison = document.createElement('div');
  comparison.className = 'analysis-block';
  comparison.innerHTML = `
    <div class="analysis-title">🔍 Algorithm-by-Algorithm Analysis</div>
    <div class="comparison-grid">
      <div class="comp-cell">
        <div class="comp-cell-title" style="color:var(--fcfs-color)">FCFS</div>
        <div class="comp-cell-body">
          Simple first-come-first-serve. Easy to implement but <strong>ignores urgency entirely</strong>.
          Critical tasks may wait behind long non-critical ones — unacceptable in hospital settings.
          Avg wait: <strong>${metrics[0].avgWaiting}u</strong>, Deadline rate: <strong>${metrics[0].deadlineSatisfactionRate}%</strong>.
        </div>
      </div>
      <div class="comp-cell">
        <div class="comp-cell-title" style="color:var(--prio-color)">Priority (Non-Preemptive)</div>
        <div class="comp-cell-body">
          Processes are ordered by priority but cannot interrupt a running task.
          Better than FCFS for real-time tasks, but <strong>low-priority tasks risk starvation</strong>.
          Avg wait: <strong>${metrics[1].avgWaiting}u</strong>, Deadline rate: <strong>${metrics[1].deadlineSatisfactionRate}%</strong>.
        </div>
      </div>
      <div class="comp-cell">
        <div class="comp-cell-title" style="color:var(--rr-color)">Round Robin (q=${document.getElementById('rrQuantum').value})</div>
        <div class="comp-cell-body">
          Fair time-slice allocation. <strong>Good response time</strong> but high context switching overhead.
          Misses deadlines for long bursts. Better for interactive than hard real-time.
          Avg wait: <strong>${metrics[2].avgWaiting}u</strong>, Deadline rate: <strong>${metrics[2].deadlineSatisfactionRate}%</strong>.
        </div>
      </div>
      <div class="comp-cell">
        <div class="comp-cell-title" style="color:var(--aging-color)">Preemptive Priority + Aging</div>
        <div class="comp-cell-body">
          Combines preemption (critical tasks interrupt immediately) with aging (low-priority tasks
          gradually boost). <strong>Best for hospital real-time systems</strong> — prevents starvation
          while honoring critical deadlines.
          Avg wait: <strong>${metrics[3].avgWaiting}u</strong>, Deadline rate: <strong>${metrics[3].deadlineSatisfactionRate}%</strong>.
        </div>
      </div>
    </div>
  `;
  container.appendChild(comparison);

  // Recommendations
  const recs = document.createElement('div');
  recs.className = 'analysis-block';
  recs.innerHTML = `
    <div class="analysis-title">✅ Recommendations for Real-Time Hospital Systems</div>
    <ul class="rec-list">
      <li><strong>Use Preemptive Priority Scheduling</strong> as the primary algorithm. It ensures critical tasks (cardiac alerts, ventilator control) immediately preempt lower-priority work, guaranteeing deadline satisfaction for life-critical processes.</li>
      <li><strong>Implement Priority Aging</strong> to prevent starvation of non-critical administrative tasks. Without aging, low-priority tasks like billing logs or lab reports may never execute, causing system-level failures.</li>
      <li><strong>Assign hard deadlines to all critical tasks.</strong> Use Earliest Deadline First (EDF) as an extension for critical-only queues to prove schedulability and guarantee no critical deadline is ever missed.</li>
      <li><strong>Separate ready queues by criticality level</strong> (multi-level queue scheduling): Queue 0 = Critical (Preemptive Priority), Queue 1 = Semi-Critical (Round Robin), Queue 2 = Non-Critical (FCFS). This prevents priority inversion.</li>
      <li><strong>Minimize context-switch overhead</strong>. In embedded medical hardware, consider fixed time slices with hardware interrupts for critical tasks rather than software-based preemption.</li>
      <li><strong>Monitor deadline miss rate</strong> in real-time dashboards. If critical deadline satisfaction drops below 100%, trigger load-shedding — drop low-priority work automatically.</li>
      <li><strong>Consider Rate Monotonic Scheduling (RMS)</strong> for periodic tasks (e.g., heart rate logged every 500ms). RMS guarantees schedulability for periodic real-time tasks if CPU utilization is below the bound n(2^(1/n) − 1).</li>
      <li><strong>Avoid Round Robin</strong> for critical medical tasks. Its fixed quantum ignores urgency and cannot guarantee deadlines, making it unsuitable as the primary algorithm in life-safety systems.</li>
    </ul>
  `;
  container.appendChild(recs);

  // PCB explanation
  const pcbInfo = document.createElement('div');
  pcbInfo.className = 'analysis-block';
  pcbInfo.innerHTML = `
    <div class="analysis-title">🗂 PCB Design & State Machine</div>
    <div class="analysis-text">
      Each process is represented by a <strong>Process Control Block (PCB)</strong> containing:
      PID, name, arrival/burst/remaining time, priority (with aging), deadline, criticality flag,
      state history, start/finish/wait/turnaround/response times, and deadline-met flag.
      <br><br>
      Processes transition through five states:
      <strong style="color:var(--blue)">NEW</strong> →
      <strong style="color:var(--amber)">READY</strong> →
      <strong style="color:var(--accent)">RUNNING</strong> →
      <strong style="color:var(--purple)">WAITING</strong> (if preempted) →
      <strong style="color:#6080ff">TERMINATED</strong>.
      Preemptive algorithms create RUNNING→READY transitions; FCFS and non-preemptive priority
      go directly from READY→RUNNING→TERMINATED.
    </div>
  `;
  container.appendChild(pcbInfo);
}

// ---- TAB SWITCHING ----
function switchTab(id, btn) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById(`tab-${id}`).classList.add('active');
  btn.classList.add('active');
}

// ---- INIT ----
loadPreset('emergency');
