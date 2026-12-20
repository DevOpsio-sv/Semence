export const DEV_WORKER_HOST = "semence.vasileva-silvena.workers.dev";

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
  if (env && isLoopbackHost(url.hostname) && env.CATALOGUE_LOCAL_ENABLED === "true") {
    return true;
  }
  return Boolean(env && isRemoteDevRequest(env, url) && env.CATALOGUE_PREVIEW_ENABLED === "true");
}

export function commerceEnabled(env: Env | undefined, url: URL, options: {
  viteDev?: boolean;
  viteMode?: string;
} = {}) {
  return cataloguePreviewEnabled(env, url, options) || Boolean(env && env.SEMENCE_RUNTIME === "production");
}

export function catalogueStorefrontEnabled(env: Env | undefined, url: URL, options: {
  viteDev?: boolean;
  viteMode?: string;
} = {}) {
  return commerceEnabled(env, url, options);
}

export function testAdaptersEnabled(env: Env | undefined, url: URL) {
  if (!env || env.SEMENCE_RUNTIME === "production") return false;
  if (env.COMMERCE_TEST_ADAPTERS !== "true") return false;
  return isLoopbackHost(url.hostname);
}

export function devUnknownStockPurchasable(env: Env | undefined, url: URL) {
  if (!env || env.SEMENCE_RUNTIME === "production") return false;
  if (env.DEV_UNTRACKED_UNKNOWN_STOCK !== "true") return false;
  return isLoopbackHost(url.hostname);
}

export function adminAuthEnabled(env: Env, url: URL) {
  if (isLoopbackHost(url.hostname) && env.ADMIN_LOCAL_AUTH_ENABLED === "true") return true;
  if (env.SEMENCE_RUNTIME === "production" && env.ADMIN_AUTH_ENABLED === "true") return true;
  return isRemoteDevRequest(env, url) && env.ADMIN_AUTH_ENABLED === "true";
}

export function indexingAllowed(env: Env | undefined, url: URL) {
  return Boolean(env && env.SEMENCE_RUNTIME === "production" && !isRemoteDevRequest(env, url) && url.hostname !== "localhost");
}
