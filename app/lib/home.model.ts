export type TopArticle = { id: number; title: string; views: number };

/** Counted from the database; `*_unpublished` covers drafts and scheduled items. */
export type HomeStatsResponse = {
  issues_count: number;
  issues_unpublished_count: number;
  articles_count: number;
  articles_unpublished_count: number;
  total_views: number;
  visitors_today: number;
  visitors_30_days: number;
  web_tracking_since: string;
  authors_count: number;
  dossiers_count: number;
  subscribers_count: number;
  devices_count: number;
  comments_count: number;
  comments_pending_count: number;
  top_articles: TopArticle[];
};
