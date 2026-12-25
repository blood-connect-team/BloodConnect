export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const BLOOD_COMPONENTS = [
  { id: 'whole_blood', label: 'Whole blood' },
  { id: 'platelets', label: 'Platelets' },
  { id: 'plasma', label: 'Plasma' },
  { id: 'not_sure', label: 'Not sure' },
];
export function formatBloodComponent(value) {
  return BLOOD_COMPONENTS.find((c) => c.id === value)?.label ?? 'Not sure';
}
export const URGENCY_LEVELS = [
  { id: 'critical', label: 'Critical', hint: 'Needed within hours' },
  { id: 'high', label: 'High', hint: 'Needed today' },
  { id: 'normal', label: 'Normal', hint: 'Choose the deadline below if known' },
];
