// When A adds B as their "father", B's own profile should show A as
// (roughly) their "child" - not re-show "father" on B's page too. This is a
// best-effort inverse since we don't track the viewer's gender; asymmetric
// pairs without a precise inverse (uncle/aunt, niece/nephew) fall back to a
// neutral label rather than guessing.
const REVERSE_LABELS: Record<string, string> = {
  father: 'child',
  mother: 'child',
  parent: 'child',
  son: 'parent',
  daughter: 'parent',
  child: 'parent',
  brother: 'sibling',
  sister: 'sibling',
  sibling: 'sibling',
  husband: 'spouse',
  wife: 'spouse',
  spouse: 'spouse',
  partner: 'partner',
  cousin: 'cousin',
  grandparent: 'grandchild',
  grandchild: 'grandparent',
  uncle: 'relative',
  aunt: 'relative',
  nephew: 'relative',
  niece: 'relative',
  other: 'relative',
};

export function reverseRelationshipLabel(relationshipType: string): string {
  return REVERSE_LABELS[relationshipType] || 'relative';
}
