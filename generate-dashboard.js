const fs = require('fs');
const path = require('path');

const resultsPath = path.join(__dirname, 'reports', 'results.json');
const outputPath = path.join(__dirname, 'reports', 'dashboard.html');

const raw = fs.readFileSync(resultsPath, 'utf8');
const cucumberResults = JSON.parse(raw);

const scenarios = [];

cucumberResults.forEach(feature => {
  feature.elements.forEach(element => {
    const steps = element.steps.map(step => ({
      keyword: step.keyword.trim(),
      text: step.name,
      result: step.result.status
    }));
    const passed = steps.every(s => s.result === 'passed' || s.result === 'skipped');
    scenarios.push({
      id: element.name.split(' ')[0],
      name: element.name,
      status: passed ? 'passed' : 'failed',
      steps: steps
    });
  });
});

const total = scenarios.length;
const passed = scenarios.filter(s => s.status === 'passed').length;
const failed = total - passed;
const rate = Math.round((passed / total) * 100);

const scenarioCards = scenarios.map((scenario, idx) => {
  const stepRows = scenario.steps.map((step, i) => `
    <div class="step-row">
      <span class="step-num">${i + 1}</span>
      <span class="step-text"><span class="step-keyword">${step.keyword}</span> ${step.text}</span>
      <span class="step-result ${step.result}">${step.result.toUpperCase()}</span>
    </div>
  `).join('');
  return `
    <div class="scenario">
      <div class="scenario-header" onclick="toggleSteps(${idx})">
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:11px;font-weight:600;color:#888;">${scenario.id}</span>
            <span class="scenario-name">${scenario.name}</span>
          </div>
        </div>
        <span style="font-size:11px;color:#888;">${scenario.steps.length} steps</span>
        <span class="badge ${scenario.status === 'passed' ? 'badge-pass' : 'badge-fail'}">${scenario.status.toUpperCase()}</span>
        <span class="chevron" id="chev-${idx}">&#9654;</span>
      </div>
      <div class="steps" id="steps-${idx}">
        <div class="step-header"><span>#</span><span>Step</span><span>Result</span></div>
        ${stepRows}
      </div>
    </div>
  `;
}).join('');

// Extract priority from scenario ID prefix
// ST, RA, NS, AB scenarios — map to priority based on known test case priorities
const priorityMap = {
  'ST-003': 'H', 'ST-004': 'H', 'ST-005': 'H', 'ST-006': 'H',
  'ST-007': 'H', 'ST-008': 'M',
  'NS-003': 'H',
  'RA-005': 'H', 'RA-008': 'H',
  'AB-002': 'H'
};

const failedScenarios = scenarios.filter(s => s.status === 'failed');

const failedH = failedScenarios.filter(s => priorityMap[s.id] === 'H').length;
const failedM = failedScenarios.filter(s => priorityMap[s.id] === 'M').length;
const failedL = failedScenarios.filter(s => priorityMap[s.id] === 'L').length;

const notReady = failedH >= 1 || failedM >= 2 || failedL >= 3;

const readinessClass = !notReady ? 'pass-state' : 'fail-state';
const readinessIcon = !notReady ? '&#10003;' : '&#9888;';
const readinessTitle = !notReady
  ? 'Phoenix Goods is ready for release'
  : 'Phoenix Goods is NOT ready for release';

let readinessSub = '';
if (!notReady) {
  readinessSub = `${rate}% pass rate · All ${total} scenarios verified · No blocking defects`;
} else {
  const reasons = [];
  if (failedH >= 1) reasons.push(`${failedH} High priority failure(s)`);
  if (failedM >= 2) reasons.push(`${failedM} Medium priority failures`);
  if (failedL >= 3) reasons.push(`${failedL} Low priority failures`);
  readinessSub = `${reasons.join(' · ')} · ${rate}% pass rate · Resolve blocking defects before go-live`;
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Phoenix Goods QA Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', sans-serif; background: #f4f6f9; color: #1a1a2e; }
    .topbar { background: #1a1a2e; color: white; padding: 16px 32px; display: flex; align-items: center; justify-content: space-between; }
    .topbar h1 { font-size: 18px; font-weight: 500; }
    .content { padding: 32px; max-width: 1100px; margin: 0 auto; }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 32px; }
    .metric { background: white; border-radius: 12px; padding: 20px; border: 1px solid #e8eaf0; }
    .metric-label { font-size: 12px; color: #888; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em; }
    .metric-value { font-size: 32px; font-weight: 600; }
    .metric-value.total { color: #1a1a2e; }
    .metric-value.pass { color: #3B6D11; }
    .metric-value.fail { color: #A32D2D; }
    .metric-value.rate { color: #185FA5; }
    .section { background: white; border-radius: 12px; padding: 24px; margin-bottom: 24px; border: 1px solid #e8eaf0; }
    .section-title { font-size: 14px; font-weight: 600; color: #1a1a2e; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid #e8eaf0; }
    .readiness { display: flex; align-items: center; gap: 16px; padding: 16px; border-radius: 8px; border: 1px solid; }
    .readiness.pass-state { background: #EAF3DE; border-color: #C0DD97; }
    .readiness.fail-state { background: #FCEBEB; border-color: #F09595; }
    .readiness-icon { font-size: 24px; }
    .readiness-title { font-size: 15px; font-weight: 600; }
    .pass-state .readiness-title { color: #3B6D11; }
    .fail-state .readiness-title { color: #A32D2D; }
    .readiness-sub { font-size: 12px; margin-top: 2px; }
    .pass-state .readiness-sub { color: #639922; }
    .fail-state .readiness-sub { color: #E24B4A; }
    .scenario { border: 1px solid #e8eaf0; border-radius: 8px; margin-bottom: 12px; overflow: hidden; }
    .scenario-header { display: flex; align-items: center; gap: 12px; padding: 14px 16px; cursor: pointer; background: #fafafa; }
    .scenario-header:hover { background: #f0f2f5; }
    .scenario-name { flex: 1; font-size: 14px; color: #1a1a2e; }
    .badge { font-size: 11px; font-weight: 600; padding: 4px 12px; border-radius: 20px; }
    .badge-pass { background: #EAF3DE; color: #3B6D11; }
    .badge-fail { background: #FCEBEB; color: #A32D2D; }
    .chevron { font-size: 12px; color: #888; transition: transform 0.2s; }
    .chevron.open { transform: rotate(90deg); }
    .steps { display: none; padding: 0 16px 16px; }
    .steps.open { display: block; }
    .step-header { display: grid; grid-template-columns: 32px 1fr 80px; gap: 8px; padding: 8px 0; font-size: 11px; color: #888; font-weight: 600; border-bottom: 1px solid #e8eaf0; margin-bottom: 4px; }
    .step-row { display: grid; grid-template-columns: 32px 1fr 80px; gap: 8px; padding: 6px 0; font-size: 13px; border-bottom: 1px solid #f4f6f9; align-items: center; }
    .step-row:last-child { border-bottom: none; }
    .step-num { color: #888; font-size: 11px; text-align: center; }
    .step-text { color: #1a1a2e; }
    .step-keyword { color: #185FA5; font-weight: 500; }
    .step-result { text-align: center; font-size: 11px; font-weight: 600; }
    .step-result.passed { color: #3B6D11; }
    .step-result.failed { color: #A32D2D; }
    .step-result.skipped { color: #854F0B; }
  </style>
</head>
<body>
<div class="topbar">
  <h1>Phoenix Goods — QA Automation Dashboard</h1>
</div>
<div class="content">
  <div class="metrics">
    <div class="metric"><div class="metric-label">Total scenarios</div><div class="metric-value total">${total}</div></div>
    <div class="metric"><div class="metric-label">Passed</div><div class="metric-value pass">${passed}</div></div>
    <div class="metric"><div class="metric-label">Failed</div><div class="metric-value fail">${failed}</div></div>
    <div class="metric"><div class="metric-label">Pass rate</div><div class="metric-value rate">${rate}%</div></div>
  </div>
  <div class="section">
    <div class="section-title">Release Readiness</div>
    <div class="readiness ${readinessClass}">
      <div class="readiness-icon">${readinessIcon}</div>
      <div>
        <div class="readiness-title">${readinessTitle}</div>
        <div class="readiness-sub">${readinessSub}</div>
      </div>
    </div>
  </div>
  <div class="section">
    <div class="section-title">Scenario Details</div>
    ${scenarioCards}
  </div>
</div>
<script>
  function toggleSteps(idx) {
    const steps = document.getElementById('steps-' + idx);
    const chev = document.getElementById('chev-' + idx);
    steps.classList.toggle('open');
    chev.classList.toggle('open');
  }
</script>
</body>
</html>`;

fs.writeFileSync(outputPath, html);
console.log('Dashboard generated at reports/dashboard.html');