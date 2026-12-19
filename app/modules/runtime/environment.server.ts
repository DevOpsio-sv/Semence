export const DEV_WORKER_HOST = "semence.vasileva-silvena.workers.dev";
export const PREVIEW_COOKIE = "semence_dev_preview";

export function isLoopbackHost(hostname: string) {
  return hostname === "127.0.0.1" || hostname === "localhost";
}

export function remoteDevHost(env: Env) {
  return (env.SEMENCE_DEV_HOST || DEV_WORKER_HOST).toLowerCase();
}

export function isRemoteDevRequest(env: Env, url: URL) {
  return env.SEMENCE_RUNTIME === "dev" && url.hostname.toLowerCase() === remoteDevHost(env);
}

export function cataloguePreviewEnabled(env: Env | undefined, url: URL, options: {
  viteDev?: boolean;
  viteMode?: string;
} = {}) {
  if (options.viteDev && options.viteMode === "catalogue-preview" && isLoopbackHost(url.hostname)) {
    return true;
  }
  return Boolean(env && isRemoteDevRequest(env, url) && env.CATALOGUE_PREVIEW_ENABLED === "true");
}

export function adminAuthEnabled(env: Env, url: URL) {
  if (isLoopbackHost(url.hostname) && env.ADMIN_LOCAL_AUTH_ENABLED === "true") return true;
  return isRemoteDevRequest(env, url) && env.ADMIN_AUTH_ENABLED === "true";
}

export function previewGateRequired(env: Env, url: URL) {
  return isRemoteDevRequest(env, url);
}

export function isPublicDevPath(pathname: string) {
  return pathname === "/healthz" || pathname === "/robots.txt" || pathname === "/dev-access";
}
