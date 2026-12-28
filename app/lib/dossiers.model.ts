export type Dossier = {
  id: number;
  title: string;
  slug: string;
  intro: string | null;
  cover_image: string | null;
  status: 'draft' | 'published';
  article_ids: number[];
  created_at: string;
  updated_at: string;
};

export type SaveDossierPayload = {
  title: string;
  /** Left empty, the server builds it from the title. */
  slug: string;
  intro: string;
  status: Dossier['status'];
  article_ids: number[];
  cover_image?: File | null;
};

export type DossierResponse = { dossier: Dossier };
export type DeleteDossierResponse = { message: string };
