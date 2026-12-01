import { getDeploymentState, verifyDeploymentContracts } from './state.mjs';

const [state, verification] = await Promise.all([getDeploymentState(), verifyDeploymentContracts()]);
const report = {
  schema: 'tgg.deploy.preflight.v1',
  status: verification.failed.length ? 'BLOCKED_CONTRACT_FAILURE' : 'PLAN_READY_NOT_APPLIED',
  checks: verification.checks,
  failed: verification.failed,
  currentState: state,
  applyExecuted: false,
  productionPromoted: false,
};
console.log(JSON.stringify(report, null, 2));
if (verification.failed.length) process.exitCode = 2;
