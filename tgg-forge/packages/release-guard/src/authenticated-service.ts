/**
 * Authentication boundary for Release Guard.
 *
 * Credentials are verified by a host-owned identity provider. User-supplied
 * actor labels and role strings are never accepted as proof of identity.
 */
import type { Approval, Release, RollbackAdapter, DeploymentAdapter } from './index.js';
import { ReleaseGuardService } from './service.js';

export interface AuthenticatedPrincipal {
  subject: string;
  roles: ReadonlyArray<'releaser' | 'reviewer' | 'admin'>;
}

export interface ReleaseAuthenticator<Credential = unknown> {
  authenticate(credential: Credential): Promise<AuthenticatedPrincipal>;
}

export class AuthenticatedReleaseGuardService<Credential = unknown> {
  constructor(
    private readonly service: ReleaseGuardService,
    private readonly authenticator: ReleaseAuthenticator<Credential>,
  ) {}

  private async principal(credential: Credential, required?: AuthenticatedPrincipal['roles'][number]): Promise<AuthenticatedPrincipal> {
    const principal = await this.authenticator.authenticate(credential);
    if (!principal || typeof principal.subject !== 'string' || !principal.subject.trim() ||
        !Array.isArray(principal.roles)) throw new Error('identity provider returned an invalid principal');
    if (required && !principal.roles.includes(required) && !principal.roles.includes('admin')) {
      throw new Error(`authenticated principal lacks required role: ${required}`);
    }
    return principal;
  }

  async create(credential: Credential, project: string, version: string): Promise<Release> {
    const actor = await this.principal(credential, 'releaser');
    return this.service.create(project, version, actor.subject);
  }

  async requestApproval(credential: Credential, releaseId: string): Promise<Release> {
    const actor = await this.principal(credential, 'releaser');
    return this.service.requestApproval(releaseId, actor.subject);
  }

  async approve(
    credential: Credential,
    releaseId: string,
    decision: Approval['decision'],
    note?: string,
  ): Promise<Release> {
    const actor = await this.principal(credential, 'reviewer');
    // The role is derived from the authenticated principal, never caller input.
    const role: Approval['role'] = actor.roles.includes('admin') ? 'admin' : 'reviewer';
    return this.service.approve(releaseId, actor.subject, role, decision, note);
  }


  async deploy(credential: Credential, releaseId: string, adapter: DeploymentAdapter): Promise<Release> {
    const actor = await this.principal(credential, 'releaser');
    return this.service.deploy(releaseId, actor.subject, adapter);
  }

  async markDeployed(credential: Credential, releaseId: string): Promise<Release> {
    const actor = await this.principal(credential, 'releaser');
    return this.service.markDeployed(releaseId, actor.subject);
  }

  async rollback(
    credential: Credential,
    releaseId: string,
    targetReleaseId: string,
    adapter: RollbackAdapter,
  ): Promise<Release> {
    const actor = await this.principal(credential, 'admin');
    return this.service.rollback(releaseId, targetReleaseId, actor.subject, adapter);
  }
}
