export const SAFETY_REPORT_REASONS = ['harassment', 'unsafe_behavior', 'spam', 'other'] as const;
export const SAFETY_DECISION_REASONS = ['confirmed', 'insufficient_evidence', 'safety_risk'] as const;
export const SAFETY_DECISIONS = ['dismiss', 'revoke', 'ban', 'complete_deletion', 'dismiss_deletion'] as const;
export const SAFETY_RELATIONSHIPS = ['block', 'unblock', 'mute', 'unmute'] as const;
export const SAFETY_REVOKED_CLOSE_CODE = 4003;

export type ReportReason = typeof SAFETY_REPORT_REASONS[number];
export type DecisionReason = typeof SAFETY_DECISION_REASONS[number];
export type DecisionAction = typeof SAFETY_DECISIONS[number];
export type SafetyRelationshipAction = typeof SAFETY_RELATIONSHIPS[number];
export type RoomSafetyAction = { action: 'report'; reason: ReportReason } | { action: SafetyRelationshipAction };
