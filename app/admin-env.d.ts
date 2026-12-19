declare global {
  interface Env {
    ADMIN_LOCAL_AUTH_ENABLED?: string;
    ADMIN_SESSION_SECRET?: string;
    ADMIN_LOCAL_EMAIL?: string;
    ADMIN_LOCAL_PASSWORD?: string;
    ADMIN_LOCAL_NAME?: string;
  }
}
export {};
