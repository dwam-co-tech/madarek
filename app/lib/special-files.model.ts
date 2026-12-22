export type SpecialFileSource = 'upload' | 'drive';

export interface SpecialFile {
  id: number;
  title: string;
  description: string | null;
  source: SpecialFileSource;
  cover_url: string | null;
  file_url: string | null;
  file_size: number | null;
  drive_url: string | null;
  preview_url: string | null;
  download_url: string;
  is_published: boolean;
  downloads_count: number;
  created_at: string | null;
}

export interface SaveSpecialFilePayload {
  title?: string;
  description?: string;
  source?: SpecialFileSource;
  is_published?: boolean;
  drive_url?: string;
  file?: File;
  cover?: Blob;
}

export interface DriveInspection {
  name: string | null;
  thumbnail_url: string;
}
