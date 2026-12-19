declare global {
  interface Env {
    MEDIA?: R2Bucket;
    SEMENCE_RUNTIME?: string;
    SEMENCE_DEV_HOST?: string;
    CATALOGUE_PREVIEW_ENABLED?: string;
    ADMIN_AUTH_ENABLED?: string;
    ADMIN_LOCAL_AUTH_ENABLED?: string;
    ADMIN_SESSION_SECRET?: string;
    ADMIN_LOCAL_EMAIL?: string;
    ADMIN_LOCAL_PASSWORD?: string;
    ADMIN_LOCAL_NAME?: string;
    DEV_PREVIEW_SECRET?: string;
  }
}
export {};
