declare global {
  interface Env {
    MEDIA?: R2Bucket;
    SEMENCE_RUNTIME?: string;
    SEMENCE_DEV_HOST?: string;
    CATALOGUE_PREVIEW_ENABLED?: string;
    CATALOGUE_LOCAL_ENABLED?: string;
    COMMERCE_TEST_ADAPTERS?: string;
    DEV_UNTRACKED_UNKNOWN_STOCK?: string;
    ADMIN_AUTH_ENABLED?: string;
    ADMIN_LOCAL_AUTH_ENABLED?: string;
    ADMIN_SESSION_SECRET?: string;
    ADMIN_LOCAL_EMAIL?: string;
    ADMIN_LOCAL_PASSWORD?: string;
    ADMIN_LOCAL_NAME?: string;
    MYPOS_SID?: string;
    MYPOS_WALLET?: string;
    MYPOS_KEY_INDEX?: string;
    MYPOS_PRIVATE_KEY?: string;
    MYPOS_PUBLIC_CERT?: string;
    MYPOS_SANDBOX?: string;
    SPEEDY_USERNAME?: string;
    SPEEDY_PASSWORD?: string;
    SPEEDY_SERVICE_ID?: string;
    SPEEDY_CLIENT_ID?: string;
    NOTIFY_PROVIDER?: string;
    NOTIFY_API_KEY?: string;
    NOTIFY_FROM?: string;
    NOTIFY_ENDPOINT?: string;
  }
}
export {};
