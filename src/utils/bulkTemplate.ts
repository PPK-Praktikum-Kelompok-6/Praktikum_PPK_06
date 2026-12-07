import { isOfficialCourse, normalizeCourseName } from '@/constants/courses';

export type BulkInsertKind = 'LABS' | 'CLASSES' | 'STUDENTS' | 'ASSISTANTS';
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

const CLASSES_FIELDS: BulkFieldMeta[] = [
  {
    key: 'courseName',
    label: 'Mata Kuliah',
    placeholder: 'Contoh: Basis Data',
  },
  {
    key: 'classCode',
    label: 'Kode Kelas',
    placeholder: 'Contoh: A1, B2',
  },
  {
    key: 'room',
    label: 'Ruangan / Lab',
    placeholder: 'Contoh: Lab D',
  },
  {
    key: 'assistantCode',
    label: 'Kode Asprak (Opsional)',
    placeholder: 'Contoh: AST-01',
    optional: true,
  },
  {
    key: 'isOpen',
    label: 'Status Buka (Opsional)',
    placeholder: 'true / false',
    optional: true,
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
    key: 'courseName',
    label: 'Mata Kuliah (Opsional)',
    placeholder: 'Contoh: Basis Data',
    optional: true,
  },
  {
    key: 'classCode',
    label: 'Kode Kelas (Opsional)',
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
    key: 'courseName',
    label: 'Mata Kuliah (Opsional)',
    placeholder: 'Contoh: Struktur Data',
    optional: true,
  },
  {
    key: 'classCode',
    label: 'Kode Kelas (Opsional)',
    placeholder: 'Contoh: B2',
    optional: true,
  },
];

export function getBulkFieldsMeta(kind: BulkInsertKind): BulkFieldMeta[] {
  switch (kind) {
    case 'LABS':
      return LABS_FIELDS;
    case 'CLASSES':
      return CLASSES_FIELDS;
    case 'STUDENTS':
      return STUDENTS_FIELDS;
    case 'ASSISTANTS':
      return ASSISTANTS_FIELDS;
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
    case 'CLASSES':
      return 'template_bulk_kelas.csv';
    case 'STUDENTS':
      return 'template_bulk_praktikan.csv';
    case 'ASSISTANTS':
      return 'template_bulk_asprak.csv';
  }
}

export function generateBulkCsvTemplate(
  kind: BulkInsertKind,
  includeClassCols: boolean = false
): string {
  const headers = includeClassCols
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
    case 'CLASSES':
      if (includeClassCols) {
        return [
          headerLine,
          'Basis Data,A2,Lab D,AST-02,true',
          'Struktur Data,B1,Lab C,AST-01,true',
        ].join('\n');
      }
      return [
        headerLine,
        'Basis Data,A2,Lab D',
        'Struktur Data,B1,Lab C',
      ].join('\n');
    case 'STUDENTS':
      if (includeClassCols) {
        return [
          headerLine,
          'Rina Wijaya,24060124140199,rina@student.ac.id,Basis Data,A1',
          'Budi Santoso,24060124140200,budi@student.ac.id,Struktur Data,B2',
        ].join('\n');
      }
      return [
        headerLine,
        'Rina Wijaya,24060124140199,rina@student.ac.id',
        'Budi Santoso,24060124140200,budi@student.ac.id',
      ].join('\n');
    case 'ASSISTANTS':
      if (includeClassCols) {
        return [
          headerLine,
          'Dimas Pratama,AST-04,dimas@praktikum.ac.id,Basis Data,A1',
          'Nadia Putri,AST-05,nadia@praktikum.ac.id,Struktur Data,B2',
        ].join('\n');
      }
      return [
        headerLine,
        'Dimas Pratama,AST-04,dimas@praktikum.ac.id',
        'Nadia Putri,AST-05,nadia@praktikum.ac.id',
      ].join('\n');
  }
}

/**
 * Memvalidasi kelengkapan & format field wajib pada satu baris staging.
 * Mengembalikan daftar key field yang kosong atau tidak valid.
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
    } else if (field.key === 'email') {
      if (!raw.includes('@') || !raw.includes('.')) {
        missing.push(field.key);
      }
    } else if (kind === 'CLASSES' && field.key === 'courseName') {
      if (!isOfficialCourse(normalizeCourseName(raw))) {
        missing.push(field.key);
      }
    } else if (kind === 'CLASSES' && field.key === 'isOpen') {
      const normalizedBool = raw.toLowerCase();
      if (
        !['true', 'false', '1', '0', 'buka', 'tutup', 'open', 'closed'].includes(
          normalizedBool
        )
      ) {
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

  const requiredHeaders = getBulkHeaders(kind);
  const allHeaders = getAllBulkHeaders(kind);
  // Deteksi delimiter (koma atau titik koma dari Excel Indonesia)
  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const firstCells = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, '')
  );
  const allNormalized = allHeaders.map((h) => h.toLowerCase());
  const hasHeaderRow = firstCells.some((cell) => allNormalized.includes(cell));

  // Petakan indeks kolom bila header ada (mendukung kolom opsional courseName & classCode)
  const colIndexMap: Record<string, number> = {};
  if (hasHeaderRow) {
    allHeaders.forEach((key) => {
      const foundIdx = firstCells.indexOf(key.toLowerCase());
      if (foundIdx >= 0) {
        colIndexMap[key] = foundIdx;
      }
    });
  } else {
    const fallbackHeaders =
      splitCsvLine(firstLine, delimiter).length > requiredHeaders.length
        ? allHeaders
        : requiredHeaders;
    fallbackHeaders.forEach((key, idx) => {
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
