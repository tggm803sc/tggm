import fs from 'node:fs/promises';
import path from 'node:path';

async function readJson(root, relativePath) {
  return JSON.parse(await fs.readFile(path.join(root, relativePath), 'utf8'));
}

export async function getDeploymentState(root = process.cwd()) {
  const [readiness, source, validation, contract, pipeline] = await Promise.all([
    readJson(root, 'tgg-projects/production-readiness.json'),
    readJson(root, 'infra/oci/source-state.json'),
    readJson(root, 'infra/oci/VALIDATION-RECEIPT.json'),
    readJson(root, 'infra/oci/RESOURCE_MANAGER_APPLY.json'),
    readJson(root, 'tgg-deploy/pipeline.json'),
  ]);
  const blockers = readiness.corePromotionBlockers ?? [];
  return {
    schema: 'tgg.deploy.status.v1',
    authority: 'TGG',
    pipeline: pipeline.controlPlane,
    source: {
      status: source.status,
      candidateSha: source.candidateSha,
      frozenInfrastructureCommit: source.resourceManagerSource?.frozenAtCommit,
    },
    validation: {
      terraformValidate: validation.terraformValidate,
      terraformPlan: validation.terraformPlan,
      resourceManagerApply: validation.resourceManagerApply,
    },
    live: {
      controlPublicIp: source.controlPublicIp,
      hostAgentTokenProvisioned: source.hostAgentRemoteTokenProvisioned,
      hostAgentHttpsProvisioned: source.hostAgentHttpsProvisioned,
      liveHostAgentUrl: source.liveHostAgentUrl,
    },
    release: {
      readiness: readiness.status,
      blockers,
      r232: readiness.certification?.activationV21?.r232 ?? 'UNKNOWN',
      productionPromotion: readiness.frozenProduction?.promotion ?? 'UNKNOWN',
    },
    nextSafeAction: 'Open the OCI Resource Manager plan-first runbook, create a stack without auto-apply, run Plan, and review every resource before any Apply.',
    mutatingActionPerformed: false,
  };
}

export async function verifyDeploymentContracts(root = process.cwd()) {
  const [state, source, receipt, contract, pipeline] = await Promise.all([
    getDeploymentState(root),
    readJson(root, 'infra/oci/source-state.json'),
    readJson(root, 'infra/oci/VALIDATION-RECEIPT.json'),
    readJson(root, 'infra/oci/RESOURCE_MANAGER_APPLY.json'),
    readJson(root, 'tgg-deploy/pipeline.json'),
  ]);
  const checks = {
    pipelineAuthority: pipeline.authority === 'TGG',
    terraformValidationPassed: receipt.terraformValidate === 'PASS',
    resourceManagerApplyNotRun: source.resourceManagerApply === 'NOT_RUN' && receipt.resourceManagerApply === 'NOT_RUN',
    noPublicHostAgentIngress: source.hostAgent8787Public === false && source.controlIngress8787 === 'CLOSED' && source.runtimeIngress8787 === 'CLOSED',
    paidGameNodeOffByDefault: source.gameNodeDefault === false && contract.safety.gameNodeDefaultOff === true,
    paidGameNodeRequiresExplicitAllow: source.paidGameNodeRequiresExplicitAllow === true && contract.safety.paidGameNodeRequiresExplicitAllow === true,
    planFirstRequired: source.planFirstRequired === true && contract.planFirst.required === true && contract.planFirst.autoApplyOnStackCreation === false,
    adminCidrRequired: contract.safety.adminCidrRequired === true,
    remoteTokenNotProvisionedByTerraform: contract.safety.remoteTokenProvisionedByTerraform === false,
    noAutomaticPromotion: pipeline.safety.automaticProductionPromotion === false && contract.safety.automaticR232Promotion === false,
    candidateShaBound: source.candidateSha === contract.certificationCandidateSha,
    frozenInfrastructureCommitBound: source.resourceManagerSource?.frozenAtCommit === contract.gitBackedDeploy?.frozenCommit,
    statusReportsNoMutation: state.mutatingActionPerformed === false,
  };
  return { checks, failed: Object.entries(checks).filter(([, pass]) => !pass).map(([name]) => name) };
}
