const labels: Readonly<Record<string, string>> = {
  'main-gate': 'Cổng chính',
  'main-entry': 'Sảnh chính',
  academic: 'Dãy nhà học',
  auditorium: 'Hội trường',
  pond: 'Hồ tròn cách điệu',
  terrace: 'Vườn bậc thang',
  library: 'Cầu thư viện',
  sports: 'Khu thể thao',
  'rear-overlook': 'Sân Ký túc xá',
};

export function campusLandmarkName(id: string): string {
  return labels[id] ?? id;
}
