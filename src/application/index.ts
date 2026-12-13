// Application layer: use cases that orchestrate repositories and domain rules.
// Owns database transaction boundaries. PURE TypeScript (no expo / RN imports).
export * from './ports';
export * from './create-opportunity';
export * from './register-follow-up';
export * from './opportunity-mutations';
export * from './purge-expired-trash';
export * from './delete-trash';
export * from './queries';
export * from './replace-opportunity-photo';
export * from './contact-permission';
