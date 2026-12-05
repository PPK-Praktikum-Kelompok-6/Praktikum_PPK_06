export type BulkInsertKind = 'LABS' | 'STUDENTS' | 'ASSISTANTS' | 'ASLABS';
export type BulkRowDecision = 'PENDING' | 'ACCEPTED' | 'DENIED';

export interface BulkStagingRow<T extends Record<string, string> = Record<string, string>> {
  rowId: string;
  data: T;
  decision: BulkRowDecision;
  missingFields: string[];
}

export interface BulkFieldMeta {
  key: string;
  label: string;
  placeholder: string;
  keyboardType?: 'default' | 'numeric' | 'email-address';
  optional?: boolean;
}

const LABS_FIELDS: BulkFieldMeta[] = [
  { key: 'name', label: 'Nama Lab', placeholder: 'Contoh: Lab E' },
  { key: 'building', label: 'Gedung / Lokasi', placeholder: 'Contoh: Gedung E' },
  {
    key: 'latitude',
    label: 'Latitude',
    placeholder: '-7.04804',
    keyboardType: 'numeric',
  },
  {
    key: 'longitude',
    label: 'Longitude',
    placeholder: '110.44095',
    keyboardType: 'numeric',
  },
  {
    key: 'radiusMeters',
    label: 'Radius (meter)',
    placeholder: '50',
    keyboardType: 'numeric',
  },
  {
    key: 'gracePeriodMinutes',
    label: 'Batas Telat (menit)',
    placeholder: '15',
    keyboardType: 'numeric',
  },
  {
    key: 'fineAmount',
    label: 'Denda Tetap (Rp)',
    placeholder: '10000',
    keyboardType: 'numeric',
  },
];

const STUDENTS_FIELDS: BulkFieldMeta[] = [
  { key: 'studentName', label: 'Nama Praktikan', placeholder: 'Contoh: Rina Wijaya' },
  {
    key: 'studentNim',
    label: 'NIM',
    placeholder: '24060124140199',
    keyboardType: 'numeric',
  },
  {
    key: 'email',
    label: 'Email',
    placeholder: 'rina@student.ac.id',
    keyboardType: 'email-address',
  },
  {
<<<<<<< HEAD
    key: 'semester',
    label: 'Semester (Opsional)',
    placeholder: '1..6',
    keyboardType: 'numeric',
    optional: true,
  },
  {
=======
>>>>>>> main
    key: 'courseName',
    label: 'Mata Kuliah (Opsional)',
    placeholder: 'Contoh: Basis Data',
    optional: true,
  },
  {
    key: 'classCode',
<<<<<<< HEAD
    label: 'Cabang Kelas (Opsional)',
=======
    label: 'Kode Kelas (Opsional)',
>>>>>>> main
    placeholder: 'Contoh: A1, B2',
    optional: true,
  },
];

const ASSISTANTS_FIELDS: BulkFieldMeta[] = [
  { key: 'assistantName', label: 'Nama Asprak', placeholder: 'Contoh: Dimas Pratama' },
  { key: 'assistantCode', label: 'Kode Asprak', placeholder: 'Contoh: AST-04' },
  {
    key: 'email',
    label: 'Email',
    placeholder: 'dimas@praktikum.ac.id',
    keyboardType: 'email-address',
  },
  {
<<<<<<< HEAD
    key: 'semester',
    label: 'Semester (Opsional)',
    placeholder: '1..6',
    keyboardType: 'numeric',
    optional: true,
  },
  {
    key: 'courseName',
    label: 'Mata Kuliah Diampu (Opsional)',
=======
    key: 'courseName',
    label: 'Mata Kuliah (Opsional)',
>>>>>>> main
    placeholder: 'Contoh: Struktur Data',
    optional: true,
  },
  {
    key: 'classCode',
<<<<<<< HEAD
    label: 'Cabang Kelas (Opsional)',
    placeholder: 'Contoh: B1',
    optional: true,
  },
];

const ASLABS_FIELDS: BulkFieldMeta[] = [
  { key: 'aslabName', label: 'Nama Aslab', placeholder: 'Contoh: Fajar Nugraha' },
  { key: 'aslabCode', label: 'Kode Aslab', placeholder: 'Contoh: ASL-02' },
  {
    key: 'email',
    label: 'Email',
    placeholder: 'fajar.aslab@praktikum.ac.id',
    keyboardType: 'email-address',
  },
  {
    key: 'managedLab',
    label: 'Lab Tanggung Jawab (Opsional)',
    placeholder: 'Contoh: Lab D',
    optional: true,
  },
  {
    key: 'periodScope',
    label: 'Cakupan Periode (Opsional)',
    placeholder: 'GANJIL / GENAP / ALL',
=======
    label: 'Kode Kelas (Opsional)',
    placeholder: 'Contoh: B2',
>>>>>>> main
    optional: true,
  },
];

export function getBulkFieldsMeta(kind: BulkInsertKind): BulkFieldMeta[] {
  switch (kind) {
    case 'LABS':
      return LABS_FIELDS;
    case 'STUDENTS':
      return STUDENTS_FIELDS;
    case 'ASSISTANTS':
      return ASSISTANTS_FIELDS;
    case 'ASLABS':
      return ASLABS_FIELDS;
  }
}

export function getBulkHeaders(kind: BulkInsertKind): string[] {
  return getBulkFieldsMeta(kind)
    .filter((f) => !f.optional)
    .map((f) => f.key);
}

export function getAllBulkHeaders(kind: BulkInsertKind): string[] {
  return getBulkFieldsMeta(kind).map((f) => f.key);
}

export function getBulkTemplateFilename(kind: BulkInsertKind): string {
  switch (kind) {
    case 'LABS':
      return 'template_bulk_laboratorium.csv';
    case 'STUDENTS':
      return 'template_bulk_praktikan.csv';
    case 'ASSISTANTS':
      return 'template_bulk_asprak.csv';
    case 'ASLABS':
      return 'template_bulk_aslab.csv';
  }
}

export function generateBulkCsvTemplate(
  kind: BulkInsertKind,
<<<<<<< HEAD
  includeDistributionCols: boolean = false
): string {
  const headers = includeDistributionCols
=======
  includeClassCols: boolean = false
): string {
  const headers = includeClassCols
>>>>>>> main
    ? getAllBulkHeaders(kind)
    : getBulkHeaders(kind);
  const headerLine = headers.join(',');

  switch (kind) {
    case 'LABS':
      return [
        headerLine,
        'Lab D,Gedung E,-7.048043,110.440956,50,15,10000',
        'Lab E,Gedung E,-7.048320,110.440810,60,10,15000',
      ].join('\n');
    case 'STUDENTS':
<<<<<<< HEAD
      if (includeDistributionCols) {
        return [
          headerLine,
          'Rina Wijaya,24060124140199,rina@student.ac.id,1,Dasar Pemrograman,A1',
          'Budi Santoso,24060124140200,budi@student.ac.id,3,Basis Data,B2',
=======
      if (includeClassCols) {
        return [
          headerLine,
          'Rina Wijaya,24060124140199,rina@student.ac.id,Basis Data,A1',
          'Budi Santoso,24060124140200,budi@student.ac.id,Struktur Data,B2',
>>>>>>> main
        ].join('\n');
      }
      return [
        headerLine,
        'Rina Wijaya,24060124140199,rina@student.ac.id',
        'Budi Santoso,24060124140200,budi@student.ac.id',
      ].join('\n');
    case 'ASSISTANTS':
<<<<<<< HEAD
      if (includeDistributionCols) {
        return [
          headerLine,
          'Dimas Pratama,AST-04,dimas@praktikum.ac.id,1,Dasar Pemrograman,A1',
          'Nadia Putri,AST-05,nadia@praktikum.ac.id,3,Basis Data,B2',
=======
      if (includeClassCols) {
        return [
          headerLine,
          'Dimas Pratama,AST-04,dimas@praktikum.ac.id,Basis Data,A1',
          'Nadia Putri,AST-05,nadia@praktikum.ac.id,Struktur Data,B2',
>>>>>>> main
        ].join('\n');
      }
      return [
        headerLine,
        'Dimas Pratama,AST-04,dimas@praktikum.ac.id',
        'Nadia Putri,AST-05,nadia@praktikum.ac.id',
      ].join('\n');
    case 'ASLABS':
      return [
        getAllBulkHeaders('ASLABS').join(','),
        'Fajar Nugraha,ASL-02,fajar.aslab@praktikum.ac.id,Lab D,GANJIL',
        'Citra Lestari,ASL-03,citra.aslab@praktikum.ac.id,Lab C,GENAP',
      ].join('\n');
  }
}

/**
 * Memvalidasi kelengkapan & format field wajib pada satu baris staging.
 * Field dengan `optional: true` hanya divalidasi formatnya jika terisi.
 */
export function validateStagingRowData(
  kind: BulkInsertKind,
  data: Record<string, string>
): string[] {
  const missing: string[] = [];
  const fields = getBulkFieldsMeta(kind);

  for (const field of fields) {
    const raw = (data[field.key] ?? '').trim();
    if (!raw) {
      if (!field.optional) {
        missing.push(field.key);
      }
      continue;
    }

    if (field.key === 'latitude') {
      const val = Number(raw);
      if (!Number.isFinite(val) || val < -90 || val > 90) {
        missing.push(field.key);
      }
    } else if (field.key === 'longitude') {
      const val = Number(raw);
      if (!Number.isFinite(val) || val < -180 || val > 180) {
        missing.push(field.key);
      }
    } else if (field.key === 'radiusMeters') {
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 5) {
        missing.push(field.key);
      }
    } else if (field.key === 'gracePeriodMinutes' || field.key === 'fineAmount') {
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0) {
        missing.push(field.key);
      }
    } else if (field.key === 'semester') {
      const val = Number(raw);
      if (!Number.isInteger(val) || val < 1 || val > 6) {
        missing.push(field.key);
      }
    } else if (field.key === 'email') {
      if (!raw.includes('@') || !raw.includes('.')) {
        missing.push(field.key);
      }
    }
  }

  return missing;
}

/**
 * Memparsing satu baris CSV sambil menjaga koma di dalam tanda kutip ganda.
 */
function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Memparsing teks CSV menjadi daftar baris staging untuk direview dalam ScrollView.
 * Mendukung header wajib saja maupun header lengkap dengan kolom persebaran kelas/semester.
 */
export function parseBulkCsv(
  kind: BulkInsertKind,
  csvText: string
): BulkStagingRow<Record<string, string>>[] {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

<<<<<<< HEAD
  const allHeaders = getAllBulkHeaders(kind);
=======
  const requiredHeaders = getBulkHeaders(kind);
  const allHeaders = getAllBulkHeaders(kind);
  // Deteksi delimiter (koma atau titik koma dari Excel Indonesia)
>>>>>>> main
  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const firstCells = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, '')
  );
  const allNormalized = allHeaders.map((h) => h.toLowerCase());
  const hasHeaderRow = firstCells.some((cell) => allNormalized.includes(cell));

<<<<<<< HEAD
=======
  // Petakan indeks kolom bila header ada (mendukung kolom opsional courseName & classCode)
>>>>>>> main
  // Petakan indeks kolom bila header ada
  const colIndexMap: Record<string, number> = {};
  if (hasHeaderRow) {
    allHeaders.forEach((key) => {
      const foundIdx = firstCells.indexOf(key.toLowerCase());
      if (foundIdx >= 0) {
        colIndexMap[key] = foundIdx;
      }
    });
  } else {
<<<<<<< HEAD
    allHeaders.forEach((key, idx) => {
=======
    const fallbackHeaders =
      splitCsvLine(firstLine, delimiter).length > requiredHeaders.length
        ? allHeaders
        : requiredHeaders;
    fallbackHeaders.forEach((key, idx) => {
>>>>>>> main
      colIndexMap[key] = idx;
    });
  }

  const dataLines = hasHeaderRow ? lines.slice(1) : lines;
  const stamp = Date.now();

  return dataLines.map((line, index) => {
    const cells = splitCsvLine(line, delimiter);
    const data: Record<string, string> = {};
    allHeaders.forEach((key) => {
      const idx = colIndexMap[key];
      data[key] = idx !== undefined && idx >= 0 ? (cells[idx] ?? '').trim() : '';
    });

    const missingFields = validateStagingRowData(kind, data);
    return {
      rowId: `row-${stamp}-${index}`,
      data,
      decision: 'PENDING',
      missingFields,
    };
  });
}

/**
 * Membuat 1 baris kosong baru untuk input single/tambahan manual di dalam staging ScrollView.
 */
export function createEmptyStagingRow(
  kind: BulkInsertKind,
  prefill?: Partial<Record<string, string>>
): BulkStagingRow<Record<string, string>> {
  const data: Record<string, string> = {};
  getAllBulkHeaders(kind).forEach((key) => {
    data[key] = prefill?.[key] ?? '';
  });
  const missingFields = validateStagingRowData(kind, data);
  return {
    rowId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    data,
    decision: 'PENDING',
    missingFields,
  };
}
