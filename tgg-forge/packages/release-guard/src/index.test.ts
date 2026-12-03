import { describe, it, expect } from 'vitest';
import { createRelease, requestApproval, approve, markDeployed, rollback, rollbackWithVerification, summarize } from './index.js';

describe('Release Guard', () => {
  it('creates a draft release with an audit entry', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    expect(r.status).toBe('draft');
    expect(r.audit).toHaveLength(1);
  });

  it('enforces separation of duties', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    requestApproval(r, 'kilo');
    expect(() => approve(r, 'kilo', 'releaser', 'approved')).toThrow(/separation of duties/);
  });

  it('allows another approver to approve', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    requestApproval(r, 'kilo');
    approve(r, 'freebuff', 'reviewer', 'approved');
    expect(r.status).toBe('approved');
  });

  it('rejection returns to draft', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    requestApproval(r, 'kilo');
    approve(r, 'freebuff', 'reviewer', 'rejected', 'missing tests');
    expect(r.status).toBe('draft');
  });

  it('deploys only approved releases', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    expect(() => markDeployed(r, 'kilo')).toThrow(/approved/);
    requestApproval(r, 'kilo');
    approve(r, 'freebuff', 'reviewer', 'approved');
    markDeployed(r, 'freebuff');
    expect(r.status).toBe('deployed');
  });

  it('rolls back a deployed release', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    requestApproval(r, 'kilo');
    approve(r, 'freebuff', 'reviewer', 'approved');
    markDeployed(r, 'freebuff');
    rollback(r, 'rel-prev', 'freebuff');
    expect(r.status).toBe('rolled-back');
    expect(r.rollbackTo).toBe('rel-prev');
  });

  it('records rollback only after the adapter verifies deployment rollback', async () => {
    const r = createRelease('tgg-world', '1.0.0', 'owner');
    requestApproval(r, 'owner');
    approve(r, 'reviewer', 'reviewer', 'approved');
    markDeployed(r, 'reviewer');
    await expect(rollbackWithVerification(r, 'rel-prev', 'operator', async () => ({ verified: false })))
      .rejects.toThrow(/did not verify/);
    expect(r.status).toBe('deployed');
    await rollbackWithVerification(r, 'rel-prev', 'operator', async () => ({
      verified: true,
      deploymentId: 'deployment-previous',
    }));
    expect(r.status).toBe('rolled-back');
    expect(r.audit.at(-1)?.metadata).toMatchObject({
      targetReleaseId: 'rel-prev',
      verified: true,
      deploymentId: 'deployment-previous',
    });
  });

  it('summarizes a release', () => {
    const r = createRelease('tgg-world', '1.0.0', 'kilo');
    requestApproval(r, 'kilo');
    approve(r, 'freebuff', 'reviewer', 'approved');
    const s = summarize(r);
    expect(s.approvalCount).toBe(1);
    expect(s.auditCount).toBeGreaterThanOrEqual(3);
  });
  it('does not let the release creator approve their own release, even as admin', () => {
    const r = createRelease('tgg-world', '1.0.0', 'owner');
    requestApproval(r, 'owner');
    expect(() => approve(r, 'owner', 'admin', 'approved')).toThrow(/creator cannot approve/);
    expect(r.status).toBe('pending-approval');
    expect(r.approvals).toHaveLength(0);
  });

});