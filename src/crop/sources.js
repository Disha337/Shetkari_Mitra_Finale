// Organisations to verify against. verified:false = URLs written from memory, NOT checked in this build.
export const SOURCES = [
  { org: 'ICAR', url: 'https://icar.org.in', verified: false },
  { org: 'Mahatma Phule Krishi Vidyapeeth (MPKV), Rahuri', url: 'https://www.mpkv.ac.in', verified: false },
  { org: 'Dr. Panjabrao Deshmukh Krishi Vidyapeeth (PDKV), Akola', url: 'https://www.pdkv.ac.in', verified: false },
  { org: 'Vasantrao Naik Marathwada Krishi Vidyapeeth (VNMKV), Parbhani', url: 'https://www.vnmkv.ac.in', verified: false },
  { org: 'Dr. Balasaheb Sawant Konkan Krishi Vidyapeeth (DBSKKV), Dapoli', url: 'https://www.dbskkv.org', verified: false },
  { org: 'Maharashtra Department of Agriculture', url: 'https://krishi.maharashtra.gov.in', verified: false },
  { org: 'Krishi Vigyan Kendra (KVK) portal', url: 'https://kvk.icar.gov.in', verified: false },
  { org: 'Central Insecticides Board & Registration Committee (CIB&RC) — registered pesticides', url: 'https://cibrc.nic.in', verified: false },
];

// Documents whose FULL text was actually opened and read (not search snippets). Only these may back agronomy values.
export const SOURCE_DOCS = {
  'cotton-cicr-2006': {
    title: 'Approved Package of practices for Cotton: Maharashtra State (compiled by M. Sabesh, CICR; © CICR 2006-07)',
    org: 'ICAR-CICR (hosted on Vikaspedia, Govt. of India portal)',
    url: 'https://static.vikaspedia.in/media/files_en/agriculture/crop-production/package-of-practices/practices-for-maharastra.pdf',
    published: '2006-07', accessedOn: '2026-11-29', fullTextRead: true,
    caveat: 'Old document (2006-07). Its chemical lists include products since banned/restricted, so NO pesticide was taken from it.',
  },
};
// Honest access log for this research round.
export const ACCESS_LOG = [
  { source: 'cotton-cicr-2006', result: 'full text read; cotton values extracted' },
  { source: 'MPKV Rahuri cotton variety PDFs (mpkv.ac.in/Uploads/Research/10-Cotton_*.pdf)', result: 'only search-result snippets seen; NOT opened; nothing used' },
  { source: 'MPKV 2025 recommendations PDF', result: 'only snippet seen; NOT opened; nothing used' },
  { source: 'esamskriti.com cotton article', result: 'not an authoritative source; not used' },
  { source: 'Soybean, tur, sugarcane, maize, onion, grapes, pomegranate, chickpea, rice', result: 'NOT researched in this round; all fields unavailable' },
];
