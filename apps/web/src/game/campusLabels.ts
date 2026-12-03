const labels: Readonly<Record<string, string>> = {
  'main-gate': 'Cổng chính',
  'main-entry': 'Sảnh chính',
  academic: 'Dãy nhà học',
  auditorium: 'Hội trường',
  pond: 'Hồ tròn cách điệu',
  terrace: 'Vườn bậc thang',
  library: 'Cầu thư viện',
  sports: 'Khu thể thao',
  'rear-overlook': 'Vườn phía sau',
};

export function campusLandmarkName(id: string): string {
  return labels[id] ?? id;
}
