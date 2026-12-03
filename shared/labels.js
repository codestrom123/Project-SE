// Names shown on screen for the codes stored in the database. Used by the server and the React pages.
export const MUNICIPALITY = 'Sample Municipal Corporation';

export const ZONES = {
  A: 'Zone A (central)',
  B: 'Zone B (middle)',
  C: 'Zone C (outer)',
};

export const TYPES = {
  RESIDENTIAL: 'Residential',
  COMMERCIAL: 'Commercial',
  INDUSTRIAL: 'Industrial',
  VACANT: 'Vacant land',
};

export const PROPERTY_STATUS = {
  PENDING: 'Waiting for verification',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
};

export const PAYMENT_STATUS = {
  PENDING: 'Not completed',
  SUCCESS: 'Paid',
  FAILED: 'Failed',
};

export const METHODS = {
  UPI: 'UPI',
  CARD: 'Debit card',
  NETBANKING: 'Net banking',
};
