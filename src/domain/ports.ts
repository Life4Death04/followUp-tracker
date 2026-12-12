/**
 * Primitive domain ports (interfaces the domain/application depend on but do not
 * implement). PURE: no react-native / expo imports here — infrastructure
 * provides the concrete implementations (expo-crypto, Date.now, ...).
 *
 * Keeping these as interfaces is what lets business-rule tests run in plain Node
 * with trivial in-memory fakes: expo-sqlite and expo-* modules cannot load under
 * Jest, so the pure layers never import them directly.
 */

/** Source of the current time, injectable for deterministic tests. */
export interface Clock {
  /** Current time as epoch milliseconds (UTC). */
  now(): number;
}

/** Source of unique identifiers (e.g. UUID v4), injectable for tests. */
export interface IdGenerator {
  newId(): string;
}
