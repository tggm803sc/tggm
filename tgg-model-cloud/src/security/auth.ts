import crypto from "node:crypto";
import path from "node:path";
import { promises as fs } from "node:fs";
import { ensureDir, newId, nowIso, readJson, writeFileAtomic, writeJsonAtomic } from "../core/fsx.ts";
import { unauthorized } from "../core/errors.ts";

export type Role = "viewer" | "operator" | "admin";

const ROLE_RANK: Record<Role, number> = { viewer: 1, operator: 2, admin: 3 };

export interface Principal {
  tokenId: string;
  name: string;
  role: Role;
}

export interface TokenRecord {
  id: string;
  name: string;
  role: Role;
  hash: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface PublicTokenRecord {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
  lastUsedAt?: string;
}

interface TokenFile {
  version: 1;
  tokens: TokenRecord[];
}

export function hasRole(principal: Principal | null | undefined, minimum: Role): boolean {
  if (!principal) return false;
  return ROLE_RANK[principal.role] >= ROLE_RANK[minimum];
}

/** Hash a high-entropy bearer token with a server-side pepper. */
function hashToken(pepper: string, token: string): string {
  return crypto.createHash("sha256").update(pepper).update(token).digest("hex");
}

function equalHash(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  if (left.length !== right.length || left.length === 0) return false;
  return crypto.timingSafeEqual(left, right);
}

export class AuthService {
  private readonly dir: string;
  private readonly tokenFile: string;
  private readonly pepperFile: string;
  private readonly bootstrapFile: string;
  private pepper = "";
  private tokens: TokenRecord[] = [];

  constructor(dataDir: string) {
    this.dir = path.join(dataDir, "auth");
    this.tokenFile = path.join(this.dir, "tokens.json");
    this.pepperFile = path.join(this.dir, "pepper");
    this.bootstrapFile = path.join(this.dir, "bootstrap-token.txt");
  }

  /** Create the pepper, load tokens, and mint a bootstrap admin token on first boot. */
  async init(): Promise<{ bootstrapToken?: string }> {
    await ensureDir(this.dir);
    try {
      this.pepper = (await fs.readFile(this.pepperFile, "utf8")).trim();
    } catch {
      this.pepper = crypto.randomBytes(32).toString("hex");
      await writeFileAtomic(this.pepperFile, `${this.pepper}\n`, 0o600);
    }
    if (!this.pepper) throw new Error("auth pepper missing");

    const file = await readJson<TokenFile>(this.tokenFile);
    this.tokens = file?.tokens ?? [];

    if (this.tokens.length === 0) {
      const { token } = await this.createToken("bootstrap-admin", "admin");
      await writeFileAtomic(this.bootstrapFile, `${token}\n`, 0o600);
      return { bootstrapToken: token };
    }
    return {};
  }

  async createToken(name: string, role: Role): Promise<{ token: string; record: PublicTokenRecord }> {
    if (!(role in ROLE_RANK)) throw new Error(`invalid role ${role}`);
    const token = `tgg_${crypto.randomBytes(32).toString("base64url")}`;
    const record: TokenRecord = {
      id: newId("tok"),
      name: name.trim() || "unnamed",
      role,
      hash: hashToken(this.pepper, token),
      createdAt: nowIso(),
    };
    this.tokens.push(record);
    await this.persist();
    return { token, record: this.toPublic(record) };
  }

  async authenticate(token: string | null | undefined): Promise<Principal | null> {
    if (!token) return null;
    const normalized = token.trim();
    if (!normalized) return null;
    const digest = hashToken(this.pepper, normalized);
    for (const record of this.tokens) {
      if (equalHash(record.hash, digest)) {
        record.lastUsedAt = nowIso();
        await this.persist();
        return { tokenId: record.id, name: record.name, role: record.role };
      }
    }
    return null;
  }

  async require(token: string | null | undefined): Promise<Principal> {
    const principal = await this.authenticate(token);
    if (!principal) throw unauthorized("Valid bearer token required");
    return principal;
  }

  list(): PublicTokenRecord[] {
    return this.tokens.map((record) => this.toPublic(record)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async revoke(id: string): Promise<boolean> {
    const target = this.tokens.find((token) => token.id === id);
    if (!target) return false;
    if (target.role === "admin") {
      const admins = this.tokens.filter((token) => token.role === "admin" && token.id !== id);
      if (admins.length === 0) throw new Error("refusing to revoke the last admin token");
    }
    this.tokens = this.tokens.filter((token) => token.id !== id);
    await this.persist();
    return true;
  }

  /** Bootstrap token is written to disk for the operator; read it without logging it. */
  async readBootstrapToken(): Promise<string | null> {
    try {
      return (await fs.readFile(this.bootstrapFile, "utf8")).trim();
    } catch {
      return null;
    }
  }

  private toPublic(record: TokenRecord): PublicTokenRecord {
    return {
      id: record.id,
      name: record.name,
      role: record.role,
      createdAt: record.createdAt,
      lastUsedAt: record.lastUsedAt,
    };
  }

  private async persist(): Promise<void> {
    const payload: TokenFile = { version: 1, tokens: this.tokens };
    await writeJsonAtomic(this.tokenFile, payload);
    try {
      await fs.chmod(this.tokenFile, 0o600);
    } catch {
      // Windows best effort
    }
  }
}
