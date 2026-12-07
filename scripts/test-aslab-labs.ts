import {
  createEmptyStagingRow,
  generateBulkCsvTemplate,
  getBulkHeaders,
  getBulkTemplateFilename,
  parseBulkCsv,
  validateStagingRowData,
} from '../src/utils/bulkTemplate';

function assertEqual<T>(actual: T, expected: T, label: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed (${label}): expected ${String(expected)}, got ${String(actual)}`
    );
  }
}

console.log('=== RUNNING TESTS FOR SPRINT 4 ASLAB BULK & STAGING (ZAIDAN) ===\n');

// 1. Verifikasi 3 Template CSV terpisah & header masing-masing
assertEqual(
  getBulkTemplateFilename('LABS'),
  'template_bulk_laboratorium.csv',
  'filename LABS'
);
assertEqual(
  getBulkTemplateFilename('STUDENTS'),
  'template_bulk_praktikan.csv',
  'filename STUDENTS'
);
assertEqual(
  getBulkTemplateFilename('ASSISTANTS'),
  'template_bulk_asprak.csv',
  'filename ASSISTANTS'
);
assertEqual(
  getBulkHeaders('LABS').join(','),
  'name,building,latitude,longitude,radiusMeters,gracePeriodMinutes,fineAmount',
  'headers LABS'
);
assertEqual(
  getBulkHeaders('STUDENTS').join(','),
  'studentName,studentNim,email',
  'headers STUDENTS'
);
assertEqual(
  getBulkHeaders('ASSISTANTS').join(','),
  'assistantName,assistantCode,email',
  'headers ASSISTANTS'
);
console.log('[TEST 1] 3 separate CSV templates & headers PASS');

// 2. Parsing template LABS menghasilkan baris valid tanpa missingFields
const labsCsv = generateBulkCsvTemplate('LABS');
const parsedLabs = parseBulkCsv('LABS', labsCsv);
assertEqual(parsedLabs.length, 2, 'parsedLabs.length');
assertEqual(parsedLabs[0].data.name, 'Lab D', 'parsedLabs[0].name');
assertEqual(parsedLabs[0].missingFields.length, 0, 'parsedLabs[0].missingFields');
assertEqual(parsedLabs[0].decision, 'PENDING', 'parsedLabs[0].decision');
console.log('[TEST 2] Parse LABS template CSV into staging rows PASS');

// 3. Parsing STUDENTS CSV dengan field kosong & delimiter titik koma (;)
const studentsCsvSemicolon = [
  'studentName;studentNim;email',
  'Rina Wijaya;24060124140199;rina@student.ac.id',
  'Budi Santoso;;budi-invalid-email',
].join('\n');
const parsedStudents = parseBulkCsv('STUDENTS', studentsCsvSemicolon);
assertEqual(parsedStudents.length, 2, 'parsedStudents.length');
assertEqual(parsedStudents[0].missingFields.length, 0, 'student row 1 valid');
assertEqual(
  parsedStudents[1].missingFields.includes('studentNim'),
  true,
  'student row 2 missing studentNim'
);
assertEqual(
  parsedStudents[1].missingFields.includes('email'),
  true,
  'student row 2 invalid email'
);
console.log('[TEST 3] Semicolon CSV & missing/invalid field detection PASS');

// 4. Melengkapi field kosong pada staging row membuat baris valid
const updatedRow2Missing = validateStagingRowData('STUDENTS', {
  studentName: parsedStudents[1].data.studentName,
  studentNim: '24060124140200',
  email: 'budi@student.ac.id',
});
assertEqual(updatedRow2Missing.length, 0, 'updated row 2 valid after edit');
console.log('[TEST 4] Inline editing clears missingFields validation PASS');

// 5. Parsing ASSISTANTS CSV & createEmptyStagingRow
const assistantCsv = generateBulkCsvTemplate('ASSISTANTS');
const parsedAssistants = parseBulkCsv('ASSISTANTS', assistantCsv);
assertEqual(parsedAssistants.length, 2, 'parsedAssistants.length');
assertEqual(parsedAssistants[0].data.assistantCode, 'AST-04', 'assistantCode');
assertEqual(parsedAssistants[0].missingFields.length, 0, 'assistant row valid');

const blankRow = createEmptyStagingRow('LABS', { name: 'Lab Baru' });
assertEqual(blankRow.data.name, 'Lab Baru', 'prefill name');
assertEqual(blankRow.missingFields.length, 6, '6 remaining required fields');
console.log('[TEST 5] ASSISTANTS CSV & single blank staging row PASS');

// 6. Template & parsing mode "Semua Kelas" dengan kolom opsional courseName & classCode
const multiClassStudentsCsv = generateBulkCsvTemplate('STUDENTS', true);
const parsedMultiClassStudents = parseBulkCsv('STUDENTS', multiClassStudentsCsv);
assertEqual(parsedMultiClassStudents.length, 2, 'multiClassStudents.length');
assertEqual(
  parsedMultiClassStudents[0].data.courseName,
  'Basis Data',
  'multi-class student courseName'
);
assertEqual(
  parsedMultiClassStudents[0].data.classCode,
  'A1',
  'multi-class student classCode'
);
assertEqual(
  parsedMultiClassStudents[0].missingFields.length,
  0,
  'multi-class student row valid'
);
console.log('[TEST 6] Multi-class CSV template & optional class columns PASS');

// 7. Template & validasi untuk CLASSES bulk insert
assertEqual(
  getBulkTemplateFilename('CLASSES'),
  'template_bulk_kelas.csv',
  'filename CLASSES'
);
assertEqual(
  getBulkHeaders('CLASSES').join(','),
  'courseName,classCode,room',
  'headers CLASSES'
);
const classesCsv = generateBulkCsvTemplate('CLASSES', true);
const parsedClasses = parseBulkCsv('CLASSES', classesCsv);
assertEqual(parsedClasses.length, 2, 'parsedClasses.length');
assertEqual(parsedClasses[0].data.courseName, 'Basis Data', 'class courseName');
assertEqual(parsedClasses[0].data.classCode, 'A2', 'class code');
assertEqual(parsedClasses[0].missingFields.length, 0, 'class row valid');

const invalidClassMissing = validateStagingRowData('CLASSES', {
  courseName: 'Mata Kuliah Fiktif',
  classCode: 'Z9',
  room: 'Lab D',
  isOpen: 'invalid-flag',
});
assertEqual(
  invalidClassMissing.includes('courseName'),
  true,
  'reject non-official courseName'
);
assertEqual(
  invalidClassMissing.includes('isOpen'),
  true,
  'reject invalid isOpen flag'
);
console.log('[TEST 7] CLASSES CSV template, parsing, & validation PASS');

console.log('\n=== ALL SPRINT 4 ASLAB BULK & STAGING TESTS PASSED ===');
