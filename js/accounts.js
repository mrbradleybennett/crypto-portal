// The crypto accounts trades can belong to, who owns each, and the views built from them.
// owners: share of each account by person (must add up to 1).
export const ACCOUNTS = [
  { id: 'epic-consulting', short: 'EPiC CS', email: 'empowerme@epicagile.com.au', entity: 'EPiC Consulting Services Pty Ltd', group: 'epic', owners: { Brad: 0.5, Rob: 0.5 } },
  { id: 'epic-ip',         short: 'EPiC IP', email: 'crypto@epicagile.com.au',    entity: 'EPiC IP Unit Trust',               group: 'epic', owners: { Brad: 0.5, Rob: 0.5 } },
  { id: 'bennett-super',   short: 'Super',   email: 'mr.bradley.bennett@gmail.com', entity: 'Brad Bennett Family Super Fund',  group: 'bennett', owners: { Brad: 1 } },
  { id: 'bennett-trust',   short: 'Fam Trust', email: 'brad@epicagile.com.au',    entity: 'Bennett EPiC Family Trust',        group: 'bennett', owners: { Brad: 1 } },
];

export const GROUPS = { epic: 'EPiC (Brad 50% / Rob 50%)', bennett: 'Bennett (Brad 100%)' };
export const PEOPLE = ['Brad', 'Rob'];
export const UNASSIGNED = { id: '', short: 'Unassigned', email: '', entity: 'No account set', group: '', owners: {} };

export const accountById = id => ACCOUNTS.find(a => a.id === id) || UNASSIGNED;

// Views: value -> {label, weight(account) -> 0..1}
export const VIEWS = [
  { id: 'all', label: 'All 4 accounts', weight: () => 1 },
  { id: 'group:epic', label: 'EPiC only', weight: a => a.group === 'epic' ? 1 : 0 },
  { id: 'group:bennett', label: 'Bennett only', weight: a => a.group === 'bennett' ? 1 : 0 },
  ...ACCOUNTS.map(a => ({ id: 'acct:' + a.id, label: a.entity, weight: x => x.id === a.id ? 1 : 0 })),
  ...PEOPLE.map(p => ({ id: 'owner:' + p, label: `${p}'s position`, weight: a => a.owners[p] || 0 })),
  { id: 'acct:', label: 'Unassigned trades', weight: x => x.id === '' ? 1 : 0 },
];
export const viewById = id => VIEWS.find(v => v.id === id) || VIEWS[0];

// Work out the account from an exchange export's file name, e.g. "EPiC_IP_Unit_Trust_orderhistory.csv".
const squash = s => String(s).toLowerCase().replace(/[^a-z]/g, '');
export function accountFromFileName(name) {
  const n = squash(name);
  return ACCOUNTS.find(a => n.includes(squash(a.entity))) || null;
}

// Who can sign in, which account groups they can see, and whether they can change data.
// Keep in step with firestore.rules (the rules are what actually enforce this).
export const USERS = {
  'mr.bradley.bennett@gmail.com': { name: 'Brad', groups: ['epic', 'bennett'], canEdit: true },
  'brad@epicagile.com.au': { name: 'Brad', groups: ['epic', 'bennett'], canEdit: true },
  'rob@epicagile.com.au': { name: 'Rob', groups: ['epic'], canEdit: false },
};
export const userAccess = email => USERS[String(email || '').toLowerCase()] || { name: '', groups: [], canEdit: false };
