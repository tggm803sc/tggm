# TGG Cloud provider adapter contract

Provider adapters isolate infrastructure-specific APIs from the TGG Cloud project and deployment model.

## Required capabilities

Each adapter must declare:

- `providerId`, display name, adapter version, and documentation URL.
- Supported deployment targets (static site, serverless function, container, object storage).
- Authentication method and required scopes.
- Build ownership (provider-managed or TGG-managed).
- Domain, DNS, and TLS capabilities.
- Preview deployment support.
- Production promotion and rollback support.
- Deployment status and log retrieval support.
- Regional availability and known limits.

## Common operations

The initial TypeScript interface is a contract, not a claim that an implementation already exists:

```ts
type DeploymentTarget = "static-site" | "function" | "container" | "object-storage";

interface ProviderCapabilities {
  targets: DeploymentTarget[];
  previewDeployments: boolean;
  productionPromotion: boolean;
  rollback: boolean;
  customDomains: boolean;
  dnsManagement: boolean;
  tlsStatus: boolean;
  buildLogs: boolean;
  deploymentLogs: boolean;
}

interface ProviderAdapter {
  readonly providerId: string;
  readonly version: string;
  capabilities(): ProviderCapabilities;
  authorize(): Promise<ProviderConnection>;
  validateProject(input: ProjectDeploymentConfig): Promise<ValidationResult>;
  createPreview(input: DeploymentRequest): Promise<ProviderDeployment>;
  promote(input: PromotionRequest): Promise<ProviderDeployment>;
  getDeployment(providerDeploymentId: string): Promise<ProviderDeployment>;
  rollback(input: RollbackRequest): Promise<ProviderDeployment>;
  disconnect(): Promise<void>;
}
```

The implementation must validate inputs at runtime and return typed, redacted errors. Provider secrets are resolved inside the secure authorization boundary, never passed back to the browser or written to logs.

## First adapter: Cloudflare Pages

Initial scope:

- Static-site project deployment.
- GitHub-connected builds from an explicitly selected branch/commit.
- Preview URLs and deployment status.
- Custom-domain setup and TLS status where supported by the connected account.
- Link-out to provider logs and configuration when the API does not expose a safe equivalent.

Do not mark an operation supported until it has an integration test against a real authorized test project. No user token or API key should be requested in chat.

## Future adapters

Add a second provider only after the common contract is proven. Candidate adapters include a TGG-managed static artifact host, an object-storage/CDN provider, and a serverless runtime. Provider choice must be explicit per project; no silent failover that changes data residency or cost.
