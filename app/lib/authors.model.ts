import type { TopicCategory } from './topics.model';

export type Author = {
  id: number;
  name: string;
  country: string | null;
  articles_count?: number;
};

export type SaveAuthorPayload = { name: string; country: string | null };

export type ArticleAuthorInput = { id?: number; name: string; country: string | null };
export type ArticleTopicInput = { id?: number; category: TopicCategory; name: string };
export type ArticleTopic = { id: number; category: TopicCategory; name: string };

export type ArticleOptions = {
  authors: Author[];
  topics: (ArticleTopic & { articles_count: number })[];
  dossiers: { id: number; name: string; articles_count: number }[];
};
