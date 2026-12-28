export type { ArticleDTO } from './issues.model';

export type PageLink = {
  url: string | null;
  label: string;
  page: number | null;
  active: boolean;
};

export type PaginatedResponse<T> = {
  current_page: number;
  data: T[];
  first_page_url: string;
  from: number;
  last_page: number;
  last_page_url: string;
  links: PageLink[];
  next_page_url: string | null;
  path: string;
  per_page: number;
  prev_page_url: string | null;
  to: number;
  total: number;
};

export type GetArticlesResponse = PaginatedResponse<import('./issues.model').ArticleDTO>;

export type ArticleDetailResponse = {
  article: import('./issues.model').ArticleDTO & { issue: import('./issues.model').IssueDTO };
};

import type { ReferenceItem } from './issues.model';
import type { ArticleAuthorInput, ArticleTopicInput } from './authors.model';

export type UpdateArticlePayload = {
  content?: string;
  title?: string;
  slug?: string;
  open_title?: string;
  keywords?: string;
  author_name?: string;
  authors?: ArticleAuthorInput[];
  topics?: ArticleTopicInput[];
  dossiers?: { id?: number; name: string }[];
  gregorian_date?: string;
  hijri_date?: string;
  references?: ReferenceItem[];
  references_tmp?: string;
  references_remove_indexes?: number[];
  status?: string;
  className?: string;
  featured_image?: File;
  pdf_file?: File;
  issue_id?: number;
  issue_section_id?: number | null;
};

export type UpdateArticleResponse = {
  message: string;
  article: import('./issues.model').ArticleDTO;
};

export type CreateArticlePayload = {
  title: string;
  slug?: string;
  content?: string;
  open_title?: string;
  keywords?: string;
  author_name?: string;
  authors?: ArticleAuthorInput[];
  topics?: ArticleTopicInput[];
  dossiers?: { id?: number; name: string }[];
  gregorian_date?: string;
  hijri_date?: string;
  references?: ReferenceItem[];
  references_tmp?: string;
  status?: string;
  className?: string;
  featured_image?: File;
  pdf_file?: File;
  issue_section_id?: number | null;
};

export type CreateArticleResponse = {
  message: string;
  article: import('./issues.model').ArticleDTO;
};

export type SlugAvailabilityResponse = {
  available: boolean;
};
