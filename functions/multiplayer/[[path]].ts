import { proxyToBackend, type PagesProxyContext } from '../../infra/cloudflare/proxy';

export function onRequest(context: PagesProxyContext): Promise<Response> {
  return proxyToBackend(context);
}
