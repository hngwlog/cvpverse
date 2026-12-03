import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminAuditEntry,
  UserProfileSummary,
  VerificationRequestRecord,
  VerificationStatus,
} from '@cvpverse/shared';

interface StoredUser {
  id: string;
  emailHash: string;
  displayName: string;
  authMode: 'gmail';
  verificationStatus: VerificationStatus;
  verificationCode: string;
  classCohort?: string;
  messengerHandle?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

interface PersistedState {
  users: StoredUser[];
  requests: VerificationRequestRecord[];
  auditLog: AdminAuditEntry[];
}

export class VerificationStore {
  private readonly usersByEmailHash = new Map<string, StoredUser>();
  private readonly usersById = new Map<string, StoredUser>();
  private readonly sessions = new Map<string, string>();
  private readonly requestsById = new Map<string, VerificationRequestRecord>();
  private readonly auditLog: AdminAuditEntry[] = [];
  private readonly dataFile: string | null;

  constructor(dataFile: string | null = null) {
    this.dataFile = dataFile;
    if (dataFile && fs.existsSync(dataFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8')) as Partial<PersistedState>;
        for (const user of parsed.users ?? []) {
          this.usersByEmailHash.set(user.emailHash, user);
          this.usersById.set(user.id, user);
        }
        for (const req of parsed.requests ?? []) {
          this.requestsById.set(req.id, req);
        }
        for (const entry of parsed.auditLog ?? []) {
          this.auditLog.push(entry);
        }
      } catch {
        // Ignore corrupt local dev cache and start fresh.
      }
    }
  }

  private persist(): void {
    if (!this.dataFile) return;
    const payload: PersistedState = {
      users: Array.from(this.usersById.values()),
      requests: Array.from(this.requestsById.values()),
      auditLog: this.auditLog,
    };
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
    const tmp = `${this.dataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, this.dataFile);
  }

  private hashEmail(email: string): string {
    return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  }

  private generateCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(6);
    let code = 'CVP-';
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[(bytes[i] ?? 0) % alphabet.length];
    }
    return code;
  }

  private toSummary(user: StoredUser): UserProfileSummary {
    return {
      id: user.id,
      displayName: user.displayName,
      authMode: user.authMode,
      verificationStatus: user.verificationStatus,
      verificationCode: user.verificationCode,
      ...(user.classCohort ? { classCohort: user.classCohort } : {}),
      ...(user.verificationStatus === 'verified' ? { badgeLabel: 'CVP đã xác thực' } : {}),
      ...(user.messengerHandle ? { messengerHandle: user.messengerHandle } : {}),
      ...(user.reviewedAt ? { reviewedAt: user.reviewedAt } : {}),
      ...(user.reviewNote ? { reviewNote: user.reviewNote } : {}),
    };
  }

  signInGmail(input: { email: string; displayName: string; classCohort?: string }): { sessionToken: string; user: UserProfileSummary } {
    const emailHash = this.hashEmail(input.email);
    const now = new Date().toISOString();
    let user = this.usersByEmailHash.get(emailHash);
    if (!user) {
      user = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        emailHash,
        displayName: input.displayName,
        authMode: 'gmail',
        verificationStatus: 'unverified',
        verificationCode: this.generateCode(),
        ...(input.classCohort ? { classCohort: input.classCohort } : {}),
        createdAt: now,
        updatedAt: now,
      };
      this.usersByEmailHash.set(emailHash, user);
      this.usersById.set(user.id, user);
    } else {
      user.displayName = input.displayName;
      if (input.classCohort) user.classCohort = input.classCohort;
      user.updatedAt = now;
    }

    const sessionToken = crypto.randomBytes(24).toString('hex');
    this.sessions.set(sessionToken, user.id);
    this.persist();
    return { sessionToken, user: this.toSummary(user) };
  }

  getUserBySession(sessionToken: string | undefined): UserProfileSummary | null {
    if (!sessionToken) return null;
    const userId = this.sessions.get(sessionToken);
    if (!userId) return null;
    const user = this.usersById.get(userId);
    return user ? this.toSummary(user) : null;
  }

  logout(sessionToken: string | undefined): void {
    if (!sessionToken) return;
    this.sessions.delete(sessionToken);
  }

  submitVerificationRequest(
    sessionToken: string | undefined,
    input: { messengerHandle: string; classCohort?: string; note?: string },
  ): { user: UserProfileSummary; request: VerificationRequestRecord } | null {
    if (!sessionToken) return null;
    const userId = this.sessions.get(sessionToken);
    if (!userId) return null;
    const user = this.usersById.get(userId);
    if (!user) return null;

    const now = new Date().toISOString();
    user.messengerHandle = input.messengerHandle;
    if (input.classCohort) user.classCohort = input.classCohort;
    if (user.verificationStatus !== 'verified') {
      user.verificationStatus = 'pending';
      user.reviewNote = undefined;
    }
    user.updatedAt = now;

    // Update existing pending request for this user or create a new one.
    const existing = Array.from(this.requestsById.values()).find(
      item => item.userId === user.id && item.status === 'pending',
    );
    const request: VerificationRequestRecord = existing
      ? {
          ...existing,
          displayName: user.displayName,
          messengerHandle: input.messengerHandle,
          classCohort: user.classCohort,
          note: input.note,
        }
      : {
          id: `ver_${crypto.randomBytes(6).toString('hex')}`,
          userId: user.id,
          displayName: user.displayName,
          verificationCode: user.verificationCode,
          messengerHandle: input.messengerHandle,
          ...(user.classCohort ? { classCohort: user.classCohort } : {}),
          ...(input.note ? { note: input.note } : {}),
          status: user.verificationStatus,
          createdAt: now,
        };
    this.requestsById.set(request.id, request);
    this.persist();
    return { user: this.toSummary(user), request };
  }

  listAdminQueue(): { requests: VerificationRequestRecord[]; auditLog: AdminAuditEntry[] } {
    const requests = Array.from(this.requestsById.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { requests, auditLog: [...this.auditLog].reverse() };
  }

  reviewVerificationRequest(
    requestId: string,
    decision: 'verified' | 'rejected',
    reviewNote?: string,
  ): VerificationRequestRecord | null {
    const request = this.requestsById.get(requestId);
    if (!request) return null;
    const user = this.usersById.get(request.userId);
    if (!user) return null;

    const previousStatus = user.verificationStatus;
    const now = new Date().toISOString();
    user.verificationStatus = decision;
    user.reviewedAt = now;
    user.reviewNote = reviewNote;
    user.updatedAt = now;

    const updated: VerificationRequestRecord = {
      ...request,
      status: decision,
      reviewedAt: now,
      ...(reviewNote ? { reviewNote } : {}),
    };
    this.requestsById.set(request.id, updated);

    this.auditLog.push({
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      requestId: request.id,
      userId: user.id,
      previousStatus,
      nextStatus: decision,
      ...(reviewNote ? { reviewNote } : {}),
      at: now,
    });
    this.persist();
    return updated;
  }
}
